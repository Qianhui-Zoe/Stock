# 中国公司体检静态版

这是纯静态网页版本，不做自动更新，不需要 GitHub Actions、Python 或后台。

## 部署方式

把本文件夹里的所有文件上传到 GitHub 仓库根目录：

- `index.html`
- `styles.css`
- `app.js`
- `companies.json`
- `a-share-watchlist.json`

Netlify 设置：

```text
Base directory: 留空
Build command: 留空
Publish directory: .
```

## 数据来源

当前数据来自 Project 10 已整理的中国公司体检面板，以及在 Project 11 中补充的 A 股观察池静态样本。

## 注意

仅用于学习、记录和复盘，不构成买卖建议。回购、大跌、诚信、管理层履历、现金流等信息需要回到公司公告、交易所公告和巨潮资讯网核对。
