# 词光 × Anki：遇到生词时一键加入

本仓库基于 [Word Atlas](https://github.com/designfuchen/word-atlas) 开源基础版，增加了本机 Anki 联动。词光的应用代码遵循 MIT 许可，词库文本、插画及录音遵循 CC BY 4.0；内容署名：**Word Atlas contributors — CC BY 4.0**。本分支修改了词条收藏操作，加入 AnkiConnect 调用。原项目许可详情见 [LICENSE](LICENSE) 和 [CONTENT_LICENSE.md](CONTENT_LICENSE.md)。

## 运行

1. 安装 [Anki 桌面版](https://apps.ankiweb.net/) 和 [AnkiConnect](https://ankiweb.net/shared/info/2055492159) 插件，重启 Anki。
2. 在本仓库运行 `npm ci`、`npm run dev`，打开 `http://127.0.0.1:5188`。保持 Anki 打开。
3. 在学习卡片点击「加入 Anki」，或在词条详情点击收藏。单词、释义、音标和前两条例句将写入 Anki 的「雅思｜词光生词」牌组，同时在词光里收藏。

首次加词会自动创建牌组。重复单词不会重复建卡。取消词光收藏不会删除 Anki 卡片。词光的 7,298 个词不会批量导入 Anki；只有点击的词会加入。

AnkiConnect 默认只监听本机。此联动针对本机 `127.0.0.1:5188` 使用；将网页部署到公共域名时，需要单独设计受限的连接与授权方式，不应开放 AnkiConnect 的本机接口到公网。

学习进度和个人牌组保存在浏览器与 Anki 本机，不属于本仓库内容。
