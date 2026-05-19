# Fork Changes (takeshig/claude-plugins-official)

upstream: `anthropics/claude-plugins-official`
branch: `feature/discord-resilience`

## 追加機能

### 1. Typing indicator 継続表示
Discord typing API は TTL 10s のため、長時間タスク中に indicator が消えていた問題を解消。
- `setInterval` で 8 秒ごとに `sendTyping()` を呼び続ける
- `reply` tool 完了時（成功/失敗いずれも）に `clearInterval` で停止
- 暴走防止: 5 分タイムアウトで強制停止
- 変更箇所: `external_plugins/discord/server.ts` の import 直後と `case 'reply':` 内

### 2. Gateway 切断時の gap 補完
Gateway session invalidation 後の new session 時に切断中のメッセージを取得して処理。
- `~/.claude/channels/discord/last_seen.json` にチャンネルごとの最終処理済 message_id を debounce 1s で永続化
- `client.on('ready')` 2 回目以降の発火で `messages.fetch({after: lastSeenId})` を実行
- 未登録チャンネル（新規 group / last_seen.json 不在）は「最新 ID 1 件記録のみ」で初期化、過去 fetch は絶対しない
- 100 件超の取りこぼしは stderr に警告ログ（public ch.send は避けてる）
- gap recovery で bot 自身のメッセージは skip
- 新規ファイル: `external_plugins/discord/last-seen.ts`, `external_plugins/discord/last-seen.test.ts`

### 3. Graceful shutdown
SIGINT / SIGTERM / stdin EOF いずれでも統合シャットダウン関数を呼ぶ。
- stopAllTyping → persistLastSeen.flush → client.destroy（3 秒タイムアウト）→ exit
- shuttingDown フラグで重複発火を防止

## Upstream rebase 手順

```bash
cd ~/src/github.com/takeshig/claude-plugins-official
git fetch upstream
git checkout main
git merge upstream/main
git push origin main
git checkout feature/discord-resilience
git rebase main
# 衝突したら external_plugins/discord/server.ts の以下を確認:
#   - import に './last-seen' from の追加
#   - typing 管理コード（import ブロック直後）
#   - gracefulShutdown 関数（typing コードの直後）
#   - Last-seen / gap recovery state（STATE_DIR 定義の直後）
#   - case 'reply' の try/finally + stopTyping
#   - sendTyping 一発呼び → startTyping(...) 置き換え
#   - client.once('ready') → client.on('ready') + initializeAllUnknownChannels / runGapRecovery
#   - handleInbound の last_seen 更新ブロック
#   - 起動時初期化（loadLastSeen + createDebouncedSaver、client.login の直前）
#   - stdin EOF ハンドラの統合
git push -f origin feature/discord-resilience
```

## Smoke 確認方法

| # | シナリオ | 期待結果 |
|---|---|---|
| 1 | 30〜60s かかるタスクを投げる | typing が消えずに継続表示 |
| 2 | reply 完了直後 | typing が即停止 |
| 3 | Wi-Fi を 1 分切る → 別端末から Discord 送信 → 復帰 | bot が gap 補完で拾って応答 |
| 4 | access.json に新規 group 追加 → 再起動 | 過去 fetch しない、新着のみ追従 |
| 5 | `last_seen.json` を不正 JSON にして再起動 | warn ログ + フレッシュスタート |
| 6 | (コード review のみ) 5 分タイムアウト | setTimeout の存在を目視確認 |

## 上流 PR 状態
保留中（Channel が Research preview のため様子見）。

PR を出す際は、`server.ts` の fork 追加コメント (`// === ... (fork addition) ===` 等) と handleInbound 内の日本語コメントを英訳する必要あり。

## ユニットテスト
- `bun test external_plugins/discord/last-seen.test.ts` で 9 件 pass
