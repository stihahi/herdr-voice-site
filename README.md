# herdr-voice-site

Twilio の A2P 10DLC / Toll-Free 審査に提出する公開ページ 3 種。
GitHub Pages（`main` ブランチの `/docs`）で配信する静的サイトで、ビルド不要・ログイン不要。

| ページ | URL |
|---|---|
| 登録方法（オプトイン案内・審査提出用） | https://stihahi.github.io/herdr-voice-site/ |
| プライバシーポリシー | https://stihahi.github.io/herdr-voice-site/privacy.html |
| 利用規約 | https://stihahi.github.io/herdr-voice-site/terms.html |

> **注意: 電話番号はプレースホルダです。** `+1 (555) 123-4567` は 555 番（フィクション用の予約帯）で、
> 実在の番号ではありません。Twilio で取得した実番号に差し替えてから審査に出してください。

## 構成

```
site.config.json   ブランド名・電話番号・連絡先・施行日など（唯一の設定箇所）
build.mjs          ゼロ依存の生成スクリプト（site.config.json -> docs/*.html）
docs/              生成物（コミットする。ここが GitHub Pages の配信元）
  index.html       登録案内（Text START to <番号>）
  privacy.html     プライバシーポリシー
  terms.html       利用規約
  .nojekyll        Jekyll 処理を無効化
```

- 外部フォント・CDN・外部 URL は使っていない（CSS は各ページにインライン、システムフォントのみ）。
- ページ間リンクは `./privacy.html` のような相対リンクなので、プロジェクトページのサブパスでも壊れない。
- 配信は `main` の `/docs` をそのまま返すだけ。GitHub Actions は使っていない。

## 差し替え手順（電話番号・ブランド・連絡先・施行日）

1. `site.config.json` を編集する。差し替える項目はこのファイルだけ:

   ```json
   {
     "brand": "herdr voice",
     "serviceName": "herdr voice",
     "phone": "+1 (555) 123-4567",     <- 実番号（例 "+1 415 555 0100" でも可。数字が 10〜15 桁）
     "contactEmail": "mpstihahi@gmail.com",
     "effectiveDate": "2026-11-28",     <- YYYY-MM-DD
     "operator": "...",                 <- 運営者の説明文
     "serviceDescription": "...",       <- サービスの説明文
     "maxMessagesPerDay": 20,
     "retentionDays": 90,
     "logRetentionDays": 30,
     "siteUrl": "https://stihahi.github.io/herdr-voice-site"
   }
   ```

2. 生成する（Node.js 18 以上、依存パッケージのインストールは不要）:

   ```bash
   node build.mjs
   ```

   `site.config.json` から `docs/index.html` / `docs/privacy.html` / `docs/terms.html` /
   `docs/.nojekyll` を作り直し、必須文言（START / STOP / HELP / do not share /
   Message and data rates may apply / Carriers are not liable など）が生成物に入っているかを
   その場で検査する。1 つでも欠ければ非ゼロで終了する。

3. 差分を確認して push する:

   ```bash
   git diff --stat
   git add docs site.config.json
   git commit -m "chore: update program details"
   git push origin main
   ```

4. Pages の再ビルドを待つ（通常 30 秒〜2 分）。反映後に確認:

   ```bash
   for p in "" privacy.html terms.html; do
     curl -sS -o /dev/null -w "%{http_code} %{url_effective}\n" \
       "https://stihahi.github.io/herdr-voice-site/$p"
   done
   ```

   ブラウザ側にキャッシュが残る場合はスーパーリロード。CDN のキャッシュで古い版が出るときは
   10 分ほど待つ。

**`docs/*.html` を直接編集しない。** 次の `node build.mjs` で上書きされる。文言を変えるときは
`build.mjs` のテンプレート側を直す。

## 審査要件と該当箇所（チェックリスト）

A2P 10DLC / Toll-Free の審査で見られる項目と、このサイトでの該当箇所。grep で確認するときの
文字列も添えた（生成物 `docs/*.html` にそのまま入っている）。

### 登録案内 `docs/index.html`

| 要件 | 該当箇所 | 確認用の文字列 |
|---|---|---|
| 最上部に大きく「Text START to <番号>」 | `<h1>` 直後の `.hero` | `Text START to` |
| 何が届くか | 「What the first exchange looks like」「What herdr voice is」 | — |
| メッセージ頻度 | 「Message frequency」 | `Message frequency varies.` |
| 料金の注意 | 「Cost」 | `Message and data rates may apply.` |
| STOP / HELP | 「Help and cancellation」（太字） | `Text HELP for help. Text STOP to cancel.` |
| privacy / terms へのリンク | 「Privacy and terms」、ナビ、フッタ | `./privacy.html` `./terms.html` |
| キーワード方式のオプトインである説明 | 「Why you have to text START first」 | — |
| SMS 画面の図（HTML/CSS のみ） | 「What the first exchange looks like」の `.phone` | — |

### プライバシーポリシー `docs/privacy.html`

| 要件 | 該当箇所 | 確認用の文字列 |
|---|---|---|
| ブランド名・サービス名 | §1, §2 | `herdr voice` |
| 収集する情報（電話番号／本文とメタデータ／オプトイン記録／通話メタデータ） | §3 | `Message content and metadata` / `Call metadata` |
| 利用目的（返信・状態保持・障害対応・不正利用防止） | §4 | — |
| マーケティング目的で共有しない（指定の 2 文をそのまま） | §5 の `.callout` | `We do not share your SMS opt-in data with third parties` / `No mobile information will be shared with third parties` |
| 委託先（Twilio）は処理委託で、販売しない | §5 | `Twilio` |
| 保持期間 | §6 | — |
| 安全管理 | §7 | — |
| 未成年 | §8 | — |
| 変更通知 | §10 | — |
| 連絡先 | §11 | `mpstihahi@gmail.com` |
| 施行日 | 冒頭と §12 | `November 28, 2026` |

### 利用規約 `docs/terms.html`

| 要件 | 該当箇所 | 確認用の文字列 |
|---|---|---|
| サービスの説明 | §1 | — |
| メッセージ頻度（目安 1 日 20 通） | §3 | `Message frequency varies.` |
| 料金がかかる場合がある | §4 | `Message and data rates may apply.` |
| 問い合わせ先 | §5, §13 | `mpstihahi@gmail.com` |
| HELP / STOP を太字で | §5 | `Text HELP for help. Text STOP to cancel.` |
| プライバシーポリシーへのリンク | §6 | `./privacy.html` |
| キャリア免責 | §7 | `Carriers are not liable for delayed or undelivered messages.` |
| 保証の否認 | §9 | `as is` |
| 変更 | §11 | — |
| 準拠法（米国・居住州） | §12 | `Governing law` |

### 配信条件

| 要件 | 状態 |
|---|---|
| 3 URL が https でログインなしで開ける | public リポジトリ + Pages 公開設定（`main` / `/docs`） |
| リダイレクトなしで 200 | 各ページは `docs/` 直下の実ファイル（拡張子つき） |
| 外部フォント・CDN 不使用 | `build.mjs` の検査で `http(s)://` が 0 件であることを確認済み |
| モバイル対応 | viewport 指定 + 390 / 768 / 1280px で横スクロールが出ないことを確認済み |
| 相互リンク | 3 ページのナビとフッタから相互にリンク |

## GitHub Pages の設定

- Source: `Deploy from a branch` / Branch: `main` / Folder: `/docs`
- `docs/.nojekyll` があるため Jekyll は通らない（アンダースコア入りファイルもそのまま配信される）。
- リポジトリは public。Pages の公開設定も public（Private の Pages は Pro 以上が必要で、
  審査員がログインなしで開けなくなる）。

設定を作り直す場合:

```bash
gh api -X POST repos/stihahi/herdr-voice-site/pages \
  -f 'source[branch]=main' -f 'source[path]=/docs'
# 既に有効な場合は PATCH
gh api -X PATCH repos/stihahi/herdr-voice-site/pages \
  -f 'source[branch]=main' -f 'source[path]=/docs'
```

## メモ

- 審査では「番号が実在すること」「START の記録が取れること」も見られる。番号を差し替えたら、
  実機から実際に `START` を送って Twilio 側にオプトインの記録が残ることを確認する。
- 本文は英語（審査員が読む言語）。日本語版が必要になったら `build.mjs` にページを足す。
- サイトはアプリ本体のリポジトリ（private の `herdr-voice`）とは独立している。アプリ側の
  README からこのサイトへリンクしているだけで、コードの共有はない。
