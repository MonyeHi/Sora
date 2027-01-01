// Authored interface copy only. Never translate a user string or a KG identifier.
const messages = new Map(
  `
Account|账户|アカウント
If no code arrives, sign out first, then choose Email code.|如果未收到验证码，请先退出登录，再选择邮箱验证码。|コードが届かない場合はログアウトしてからメール認証を選んでください。
Email code|邮箱验证码|メール認証
Use an email code to join, sign in or reset your password.|通过邮箱验证码注册、登录或重设密码。|メール認証で登録・ログイン・パスワードの再設定ができます。
Sign in with password|使用密码登录|パスワードでログイン
Email|邮箱|メールアドレス
Password|密码|パスワード
Forgot password?|忘记密码？|パスワードを忘れた場合
Learning history|学习记录|学習履歴
Sync now|立即同步|今すぐ同期
Merge progress on demand. Photos and keys stay on this device.|手动合并学习进度。照片和密钥仅保存在本机。|手動で進捗を統合します。写真と鍵は端末に残ります。
Password & security|密码与安全|パスワードとセキュリティ
New password|新密码|新しいパスワード
Confirm password|确认密码|パスワードの確認
Use 12–128 characters. Saving signs out all devices.|请输入 12–128 个字符。保存后所有设备将退出登录。|12〜128文字で設定します。保存すると全端末からログアウトします。
Save password|保存密码|パスワードを保存
Verify by email to set a password or delete your account.|设置密码或注销账户前请验证邮箱。|パスワードの設定・退会にはメール認証が必要です。
Verify by email|验证邮箱|メールで認証
Sign out all devices|退出所有设备|全端末からログアウト
Delete account|注销账户|アカウントを削除
Yobina Pro · US$4.99 / month|Yobina Pro · 每月 4.99 美元|Yobina Pro · 月額4.99米ドル
Subscribe with Creem|通过 Creem 订阅|Creem で登録
Manage subscription|管理订阅|契約を管理
Refresh status|刷新状态|状態を更新
Last sync · {0}|上次同步 · {0}|最終同期 · {0}
Test mode|测试模式|テストモード
Billing is not available yet.|订阅暂未开放。|現在は登録できません。
Pro ends {0}|Pro 将于 {0} 到期|Pro 終了日 {0}
Pro active through {0}|Pro 有效期至 {0}|Pro 有効期限 {0}
Check payment in Creem.|请在 Creem 查看付款状态。|Creem でお支払いをご確認ください。
Renews monthly until canceled in Creem.|每月自动续订，可在 Creem 取消。|毎月自動更新。Creem で解約できます。
Too many attempts. Try again later.|尝试次数过多，请稍后重试。|しばらくしてからお試しください。
Check your email and password.|请检查邮箱和密码。|メールアドレスとパスワードをご確認ください。
Finish checkout or end your subscription first.|请先完成支付或结束订阅。|先にお支払いまたは契約を終了してください。
Account changed. Refresh and try again.|账户已更新，请刷新后重试。|更新して再度お試しください。
History exceeds the cloud size limit.|记录超出云端容量限制。|履歴が同期の上限を超えています。
Verify your email again.|请重新验证邮箱。|もう一度メール認証してください。
Could not complete the request. Try again.|请求失败，请重试。|処理できませんでした。再度お試しください。
Merge all learning history on this device with {0}? The merged history stays here after sign-out.|将本机全部学习记录与 {0} 合并？退出后合并记录仍会保留在本机。|端末の全学習履歴を {0} と統合しますか？ログアウト後も端末に残ります。
History synced.|记录已同步。|同期しました。
Permanently delete your account and cloud history? Local records will remain.|永久注销账户并删除云端记录？本机记录将保留。|アカウントとクラウド履歴を完全に削除しますか？端末の記録は残ります。
Passwords do not match.|两次输入的密码不一致。|パスワードが一致しません。
Sign in|登录|ログイン
Guest|访客|ゲスト
Sign out|退出登录|ログアウト
Offline · Local tools still work.|离线模式 · 本地功能仍可使用。|オフラインでも端末の機能は使えます。
Sign in for DeepSeek translation, pronunciation and photo text recognition. Scans stay on this device.|登录后可使用 DeepSeek 翻译、读音和图片文字识别。扫描记录保存在本机。|ログインで DeepSeek の翻訳・読み上げ補助・文字認識が使えます。記録は端末に保存されます。
Hold a translation or Retry to use DeepSeek. Photos are sent only after confirmation.|长按译文或重试可使用 DeepSeek。照片仅在确认后发送。|訳文か再試行を長押しすると DeepSeek を使えます。写真は確認後に送信されます。
Cloud tools are currently unavailable.|云端服务暂不可用。|クラウド機能は現在利用できません。
Sign in again in Settings.|请在设置中重新登录。|設定で再度ログインしてください。
Send this frame to DeepSeek to read printed text?|将此画面发送给 DeepSeek 识别文字？|この画像を DeepSeek に送信して文字を読み取りますか？
Appearance|外观|外観
System|跟随系统|システム設定
Light|浅色|ライト
Dark|深色|ダーク
Cloud OCR|云端识字|クラウド読取
Encrypted backup|加密备份|暗号化バックアップ
Includes photos and custom labels. Other downloads and folder copies are unencrypted.|含照片和自定义标签。其他下载和文件夹副本未加密。|写真と個人ラベルを含みます。他のダウンロードとフォルダのコピーは暗号化されません。
Use a separate passphrase of at least 12 characters. It cannot be recovered.|请使用单独的至少 12 位密码，丢失后无法找回。|専用の12文字以上のパスフレーズをご使用ください。復元はできません。
Backup passphrase|备份密码|バックアップのパスフレーズ
Confirm passphrase|确认备份密码|パスフレーズの確認
Download|下载|ダウンロード
Wrong passphrase or damaged backup.|密码错误或备份已损坏。|パスフレーズが違うか、バックアップが破損しています。
Add a word|添加单词|単語を追加
Your word|输入单词|単語を入力
My word|我的单词|自分の単語
Reading (optional)|读音（选填）|読み方（任意）
Meaning (optional)|释义（选填）|意味（任意）
Save to Gallery|保存到图鉴|ギャラリーに保存
Saved to Gallery|已保存到图鉴|ギャラリーに保存しました
Tap or drag to place the pin|点按或拖动定位|タップまたはドラッグで位置を指定
Check the word and try again.|请检查单词后重试。|入力を確認してください。
Private label · Included in local backups|私人标签 · 包含在本地备份中|個人ラベル · 端末のバックアップに含まれます
Link to existing word|关联现有单词|既存の単語にリンク
Photos off|不保存照片|写真保存オフ
Tagged photo|带标签照片|ラベル付き写真
Photo without tag|无标签照片|ラベルなしの写真
Read text|识别文字|文字を読む
Read on device|本机识别|端末で読み取る
Drag to crop|拖动裁剪|ドラッグで切り抜き
Reset|重置|リセット
Rotate|旋转|回転
Send image|发送图片|画像を送信
Send this image to DeepSeek to read printed text?|将这张图片发送至 DeepSeek 识别印刷文字？|印刷文字を読み取るために、この画像を DeepSeek に送りますか？
Edit|编辑|編集
Edit text|编辑文字|テキストを編集
Copy|复制|コピー
Copied|已复制|コピーしました
Reading language|朗读语言|読み上げ言語
No text found. Crop closer or rotate the image.|未找到文字。请裁剪文字区域或旋转图片。|文字を検出できません。切り抜きや回転をお試しください。
First 36 regions scanned. Crop to read more.|已识别前 36 个区域。可裁剪后继续识别。|最初の36領域を読み取りました。続きは切り抜いてください。
Check unclear text before using it.|部分文字不够清晰，请核对。|不鮮明な文字があります。内容をご確認ください。
On-device reading failed. Try a smaller crop.|本机识别失败，请缩小裁剪范围。|読み取れませんでした。範囲を小さくしてお試しください。
Crop or edit to translate up to 2,400 characters.|请裁剪或编辑至 2,400 字以内再翻译。|2,400文字以内に切り抜くか編集してから翻訳してください。
Send frame|发送画面|画像を送信
Reading text…|正在识别文字…|読み取り中…
No text found.|未检测到文字。|文字が見つかりません。
Cloud OCR unavailable. Check your connection or account.|云端识字不可用，请检查网络或账户。|クラウド読取を利用できません。接続とアカウントを確認してください。
Encrypted token saved for {0}|已为 {0} 保存加密令牌|{0} のトークンを暗号化して保存済み
Imported {0} records|已导入 {0} 条记录|{0} 件の記録を読み込みました
Reading learning records…|正在读取学习记录…|学習記録を読み込み中…
Matched {0} of {1} learning records.|已匹配 {0} / {1} 条学习记录。|学習記録 {1} 件のうち {0} 件が一致しました。
No backup available.|没有可用的备份。|バックアップがありません。
Cancel|取消|キャンセル
Close without saving|不保存并关闭|保存せず閉じる
Related|相关|関連
Show photo|展开照片|写真を表示
Hide photo|收起照片|写真を隠す
Remove the encrypted GitHub token from this device? Learning records will stay.|从本机移除加密的 GitHub 令牌？学习记录会保留。|端末の暗号化された GitHub トークンを削除しますか？学習履歴は残ります。
Gallery|图鉴|ギャラリー
Settings|设置|設定
English frequency rank|英语词频排名|英語の頻度順位
English in view|镜头里的英语|カメラで学ぶ英語
Play sample · Welcome to Yobina, your world of English.|试听 · Welcome to Yobina, your world of English.|試聴 · Welcome to Yobina, your world of English.
Alphabetical|字母顺序|アルファベット順
Cloud voice|云端朗读|クラウド音声
Translate|翻译|翻訳
Translating…|翻译中…|翻訳中…
Preparing speech…|正在生成语音…|音声を作成中…
Cloud retry failed. Please try again.|云端请求失败，请重试。|クラウド処理に失敗しました。再試行してください。
Japanese in view|镜头里的日语|カメラで学ぶ日本語
Camera|相机|カメラ
Import|导入|読み込む
Install app|安装应用|インストール
Preparing…|准备中…|準備中…
Close camera|关闭相机|カメラを閉じる
Saving voices and text recognition|正在保存离线语音和文字识别|音声と文字認識を保存中
Preparing offline files|正在准备离线文件|オフラインデータを準備中
Starting recognition|正在启动识别|認識を起動中
Updating Yobina|正在更新 Yobina|Yobina を更新中
Update ready|更新就绪|更新準備完了
Refresh|刷新|再読み込み
Update failed · Using saved version|更新失败，继续使用已安装版本|更新できなかったため以前の版を使用します
Recognition failed · Reload to retry|识别启动失败，请刷新|認識を開始できません。再読み込みしてください
Available offline|离线可用|オフラインで利用可能
Offline setup unavailable|无法完成离线安装|オフライン設定ができません
HTTPS required for offline use|离线使用需要 HTTPS|オフライン利用には HTTPS が必要です
Which one fits?|哪一个更合适？|どれが合いますか？
Possible matches|可能的匹配|候補
Retry|重试|再試行
Next|下一个|次へ
Done|完成|完了
Save and scan the next item|保存并扫描下一件物品|保存して次をスキャン
Starting…|启动中…|起動中…
Ready for the next scan|可以继续扫描|次のスキャンができます
Tap an object to focus|点按物体进行识别|対象をタップしてください
Hold steady · Tap an object to focus|保持稳定，点按物体进行识别|カメラを固定し、対象をタップ
Checking this spot…|正在识别这里…|ここを確認中…
No clear match|没有明确匹配|はっきり認識できません
Choose a word or retry|选择一个词或重试|単語を選ぶか再試行
Tap for details · Drag to place|点按查看详情，拖动调整位置|タップで詳細、ドラッグで移動
Out of view · Retry or move back|已离开画面，请移回或重试|画面外です。戻すか再試行してください
Drag to position · Next saves|拖动调整位置，点“下一个”保存|ドラッグで移動し「次へ」で保存
Drag to position · × saves|拖动调整位置，点 × 保存|ドラッグで移動し × で保存
Drag to position · Photos off|拖动调整位置，照片保存已关闭|ドラッグで移動・写真保存オフ
Save without a tag|保存时不加标签|タグなしで保存
Saved · Point at the next item|已保存，请对准下一件物品|保存しました。次の対象に向けてください
Couldn’t save · Try again|保存失败，请重试|保存できません。もう一度お試しください
Save failed. Close without saving this view?|保存失败。不保存就关闭吗？|保存できませんでした。保存せずに閉じますか？
Close|关闭|閉じる
Back to home|返回主页|ホームに戻る
Favorite|收藏|お気に入り
Listen to word|播放单词发音|単語を再生
Listen to|播放发音|発音を聞く
Examples|例句|例文
Tap to hear · Hold for ½ speed|点按朗读 · 长按半速|タップで再生・長押しで半速
New to me|还不熟悉|まだ知らない
I know this|已经掌握|知っている
Scan details & options|扫描详情与操作|スキャンの詳細と操作
Correct|识别正确|認識は正しい
Incorrect|识别有误|認識が違う
Remembered|已记住|記憶しました
Quiz me|小测验|クイズ
What does {0} mean?|「{0}」是什么意思？|「{0}」の意味は？
Hide 7d|隐藏 7 天|7日間非表示
Delete scan record|删除扫描记录|スキャン記録を削除
Recycle bin|回收站|ごみ箱
Select|选择|選択
Select all|全选|すべて選択
Deselect all|取消全选|選択を解除
{0} selected|已选 {0} 项|{0}件選択中
Move to recycle bin|移到回收站|ごみ箱へ移動
Move {0} records to the recycle bin? They can be restored within 30 days.|将 {0} 条记录移到回收站？30 天内可恢复。|{0}件の記録をごみ箱へ移動しますか？30日以内なら復元できます。
Offline voice is not downloaded yet. Connect once to finish downloading it.|离线语音尚未下载完成。联网一次即可完成下载。|オフライン音声がまだダウンロードされていません。一度接続してダウンロードを完了してください。
Offline voice could not start. Tap to try again.|离线语音未能启动，点按重试。|オフライン音声を開始できませんでした。タップして再試行してください。
Restore|恢复|復元
Clear recycle bin|清空回收站|ごみ箱を空にする
Deleted records are kept for 30 days.|删除的记录保留 30 天。|削除した記録は30日間保持されます。
English|英语|英語
Japanese|日语|日本語
{0} days left|还剩 {0} 天|残り{0}日
Clears today|今天自动清空|本日自動削除
Permanently delete all {0} records in the recycle bin? This cannot be undone.|永久删除回收站中的全部 {0} 条记录？此操作无法撤销。|ごみ箱の{0}件をすべて完全に削除しますか？元に戻せません。
Move {0} to the recycle bin? It can be restored within 30 days.|将「{0}」移到回收站？30 天内可恢复。|「{0}」をごみ箱へ移動しますか？30日以内なら復元できます。
Recycle bin is empty.|回收站是空的。|ごみ箱は空です。
Delete the scan record for {0}? Its sightings, saved photo and visual example will be removed. Study progress will stay.|删除「{0}」的扫描记录、照片和视觉记忆？学习进度将保留。|「{0}」のスキャン記録、写真、視覚記憶を削除しますか？学習の進み具合は残ります。
Could not delete this scan. Please retry.|无法删除，请重试。|削除できません。もう一度お試しください。
Related language · not observed|关联词汇 · 未在画面中确认|関連語・画像での確認なし
First seen|首次发现|初回
Last seen|上次发现|前回
Sightings|发现次数|発見回数
Saved photo|已保存的照片|保存した写真
Delete photo|删除照片|写真を削除
Delete this photo? The word and learning history will stay.|删除这张照片？单词和学习记录将保留。|写真を削除しますか？単語と学習履歴は残ります。
Earlier|上次|以前
Forget visual example|忘记此视觉记忆|この視覚記憶を削除
Remember this photo|记住这张照片|この写真を記憶
Confirm this photo shows {0} and use it for recognition on this device?|确认这张照片中有「{0}」，并在此设备上用于识别？|「{0}」の写真としてこの端末での認識に使いますか？
Couldn’t update · Retry|更新失败，请重试|更新できません。再試行してください
Language & appearance|语言与外观|言語と外観
Speech|语音|音声
Interface|界面语言|表示言語
Study language|学习语言|学習言語
Gallery & privacy|图鉴与隐私|ギャラリーとプライバシー
Save photos locally|在本机保存照片|端末に写真を保存
Keep one photo per word. Turn off for a text-only Gallery.|每个词保留一张照片。关闭后图鉴只显示文字。|単語ごとに写真を1枚保存します。オフにすると文字だけ表示します。
Include word tag|在照片上添加单词标签|単語タグを入れる
Personal visual memory|个人视觉记忆|自分の視覚記憶
Clear visual examples|清空视觉记忆|視覚記憶を消去
Clear visual examples? Your Gallery and learning history will stay.|清空视觉记忆？图鉴和学习记录将保留。|視覚記憶を消去しますか？ギャラリーと学習履歴は残ります。
{0} saved · New photos are remembered on this device. About 3 KB per word.|已保存 {0} 条。新照片会在本机自动记忆，每个词约 3 KB。|{0}件保存済み。新しい写真は端末に記憶されます。単語ごとに約3 KBです。
Learning & camera|学习与相机|学習とカメラ
Japanese level|日语水平|日本語レベル
Beginner|初级|初級
Intermediate|中级|中級
Advanced|高级|上級
Scan mode|扫描模式|スキャン範囲
Full view|全画面|全体
Center only|仅中心|中央のみ
Bubble readings|标签读音|ふりがな
Always|始终显示|常に表示
After a pause|稍后显示|少し後に表示
On tap only|点按时显示|タップ時のみ
Pronunciation speed|朗读速度|読み上げ速度
Play sample|试听|試聴
Pause sample|暂停试听|試聴を一時停止
Resume sample|继续试听|試聴を再開
Hide photo labels|隐藏照片标签|写真のラベルを隠す
Show photo labels|显示照片标签|写真のラベルを表示
Slow|慢速|ゆっくり
Normal|正常|標準
Fast|快速|速い
Play sample · Yobinaへようこそ。日本語の世界です。|试听 · Yobinaへようこそ。日本語の世界です。|試聴 · Yobinaへようこそ。日本語の世界です。
Data & backups|数据与备份|データとバックアップ
GitHub & Yomu|GitHub 与 Yomu|GitHub と Yomu
Import from a private GitHub repository on demand. Only the learning records are merged. No uploads. Use a fine-grained token with Contents read permission for this repository only.|从私有 GitHub 仓库导入并合并学习记录，不会上传数据。请使用仅可读取该仓库内容的细粒度令牌。|非公開の GitHub リポジトリから学習記録だけを取り込みます。アップロードはしません。対象のリポジトリの Contents 読み取り権限だけを持つトークンを使用してください。
Repository|仓库|リポジトリ
GitHub token|GitHub 令牌|GitHub トークン
Local passphrase|本机密码|端末用パスフレーズ
Leave blank to use encrypted token|留空以使用已加密的令牌|空欄で保存済みトークンを使用
At least 12 characters|至少 12 个字符|12文字以上
No token saved.|未保存令牌。|トークンは保存されていません。
After a successful import, the token is encrypted on this device. Enter your passphrase each time to unlock it. Keep it separate from the token.|导入成功后，令牌会加密保存在本机。每次解锁都需要密码，请与令牌分开保管。|取り込み後、トークンは端末に暗号化して保存されます。毎回パスフレーズで解除します。トークンとは別に保管してください。
Forget saved token|移除已保存的令牌|保存したトークンを削除
Import from GitHub|从 GitHub 导入|GitHub から取り込む
Export to Yomu|导出到 Yomu|Yomu へ書き出す
Import JSON|导入 JSON|JSON を取り込む
Learning backups|学习备份|学習のバックアップ
Download a copy before clearing browser data.|清除浏览器数据前请先下载备份。|ブラウザのデータを消す前にバックアップをダウンロードしてください。
JSON and word list saved in this browser.|JSON 和词表已保存在此浏览器中。|JSON と単語リストをこのブラウザに保存しました。
Word list|词表|単語リスト
Choose backup folder|选择备份文件夹|保存先を選ぶ
Stop folder copies|停止文件夹备份|フォルダへの保存を停止
Import JSON to restore missing records without replacing current ones.|导入 JSON 可恢复缺失记录，不会覆盖现有记录。|現在の記録を上書きせずに、JSON から不足した記録を復元します。
Search Gallery|搜索图鉴|ギャラリーを検索
Search gallery|搜索图鉴|ギャラリーを検索
Gallery view|图鉴视图|ギャラリー表示
Grid|网格|グリッド
Recent|最近|新着順
Reading|读音|五十音順
Favorites|收藏|お気に入り
Most seen|最多发现|回数順
Sort or filter Gallery|图鉴排序或筛选|並べ替え・絞り込み
Show more|显示更多|もっと見る
Scan an object or import a photo to collect your first word.|扫描物体或导入照片，收集第一个单词。|カメラか写真で最初の単語を見つけましょう。
No matching words. Try another search.|没有找到匹配的单词，请换个关键词。|一致する単語がありません。別の語で検索してください。
Tap the star in a word’s details to add a favorite.|轻点单词详情中的星号即可收藏。|単語の詳細で星をタップして登録します。
{0} of {1} collected|已收集 {0} / {1}|{1}語中 {0}語を発見
{0} favorites · {1} known|收藏 {0} · 已掌握 {1}|お気に入り {0} · 習得済み {1}
{0} results|{0} 条结果|{0}件
Install Yobina|安装 Yobina|Yobina をインストール
Close install guide|关闭安装指南|インストールガイドを閉じる
In Chrome, open ⋮ and choose Add to Home screen, then Install.|在 Chrome 中打开 ⋮，选择“添加到主屏幕”，然后选择“安装”。|Chrome の ⋮ から「ホーム画面に追加」→「インストール」を選びます。
In Safari, tap Share and choose Add to Home Screen. Turn on Open as Web App if shown, then tap Add.|在 Safari 中轻点“分享”，选择“添加到主屏幕”。如有“作为网页 App 打开”选项，请开启后轻点“添加”。|Safari の共有から「ホーム画面に追加」を選び、「Web アプリとして開く」があればオンにして追加します。
Desktop|电脑|パソコン
In Chrome or Edge, choose Install Yobina from the address bar or browser menu.|在 Chrome 或 Edge 中，从地址栏或浏览器菜单选择安装 Yobina。|Chrome または Edge のアドレスバーかメニューから Yobina をインストールします。
Open Yobina from its icon once while online. Wait for “Available offline” before disconnecting.|联网时从图标打开 Yobina，等到出现“离线可用”再断网。|オンラインでアイコンから一度開き、「オフラインで利用可能」と表示されるまで待ってください。
`
    .trim()
    .split("\n")
    .map((row) => {
      const [key, zh, ja] = row.split("|");
      return [key, { zh, ja }] as const;
    }),
);
export type Locale = "zh" | "ja" | "en";
export let locale: Locale = "en";
export function t(key: string, ...args: (string | number)[]) {
  const template = locale === "en" ? key : (messages.get(key)?.[locale] ?? key);
  return template.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));
}
export function localize() {
  const select = document.querySelector<HTMLSelectElement>("#language")!;
  const choice = localStorage["sora.locale"] || navigator.language;
  locale = choice.startsWith("zh")
    ? "zh"
    : choice.startsWith("ja")
      ? "ja"
      : "en";
  select.value = locale;
  const bindings: Array<() => void> = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const target = node;
    const key = target.textContent!.trim().replace(/\s+/g, " ");
    if (messages.has(key)) bindings.push(() => (target.textContent = t(key)));
  }
  document
    .querySelectorAll<HTMLElement>("[aria-label],[placeholder],[title]")
    .forEach((node) => {
      for (const attr of ["aria-label", "placeholder", "title"]) {
        const key = node.getAttribute(attr);
        if (key && messages.has(key))
          bindings.push(() => node.setAttribute(attr, t(key)));
      }
    });
  const apply = () => {
    document.documentElement.lang = locale === "zh" ? "zh-Hans" : locale;
    document.title = "Yobina · " + t("Japanese in view");
    for (const bind of bindings) bind();
  };
  apply();
  select.onchange = () => {
    locale = select.value as Locale;
    localStorage["sora.locale"] = locale;
    apply();
    window.dispatchEvent(new Event("sora-language"));
  };
}
