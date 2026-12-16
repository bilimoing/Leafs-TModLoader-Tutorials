# 叶子的 tModLoader 教程

本项目由金山文档迁移而来。

原文链接：https://www.kdocs.cn/l/crP1DDFrTik8

## 教程配图命名

- 新配图放在 `wwwroot/images/tutorials/<教程标识>/`。教程标识使用能说明主题的小写英文单词，以 `-` 分隔，例如 `dotnet-sdk-setup`。
- 按首次出现在教程里的顺序编号，如 `01.png`、`02.gif`；也可在序号后加简短说明，如 `03-install-options.png`。保留图片实际格式。同一图片重复出现时复用已有路径，序号可以跳号，不必为补齐序号重命名已有文件。
- Markdown 用站点相对路径，不加开头的 `/`，例如 `![安装选项](images/tutorials/dotnet-sdk-setup/01.png)`。改名时同步更新 `Services/image-layout.json` 和相应导入记录中的 URL，不改变尺寸记录顺序。
- `scripts/image-migration` 中的导入脚本会复用内容相同的本地图片，其他图片按教程和序号存放。现有教程优先沿用原目录；没有目录时从标题生成。可运行 `node --test scripts/tutorial-images.test.cjs` 检查引用和命名。

## 站点界面素材

站点外壳使用 `wwwroot/images/terraria/` 中的泰拉瑞亚原版 PNG，保留原文件名和相对目录。配图与界面贴图分开维护；构建和部署不依赖本机原始贴图目录。第三方评论和访问统计组件内的样式由相应服务提供。
