# looher.art 域名维护

正式域名目标为 https://looher.art/ ，后台为 https://looher.art/admin/ 。GitHub 仓库保持 looher/portfolio，Pages 使用 main 的 /docs。域名与部署状态以仓库 Settings → Pages 和公网实测为准。

## 首次切换

1. 在旧站常用浏览器的编辑器导出未发布草稿。域名不同，IndexedDB 中的草稿、授权及语言偏好不共享。已发布资源随仓库迁移。在新站只通过 HTTPS 导入草稿，检查差异，再按需重新授权。密钥不进 Git 或备份。
2. 在 GitHub 账号 Pages 中使用 TXT 验证根域所有权，保留验证记录。仓库 Pages 绑定根域后才切换 Porkbun 解析。GitHub 自动创建 docs/CNAME 提交时，先同步这次提交并核对其他更新。
3. 在 Porkbun 只替换根域和 www 的停放记录。根域 A 指向 185.199.108.153、185.199.109.153、185.199.110.153、185.199.111.153。www CNAME 指向 looher.github.io，不加协议或项目路径。保留 MX、邮件相关 TXT、域名验证记录等。不要将泛域名指向 Pages。
4. 对照权威 DNS 及公共递归解析器。证书覆盖根域和 www 后开启 Enforce HTTPS。核对 www、HTTP、旧地址 https://looher.github.io/portfolio/ 以及旧后台最终到达的地址，确认静态资源、下载、实时预览正常。

## 日常更新

- 网站源文件为 public/CNAME，每次 Vite 构建自动复制到 docs/CNAME，两份文件均需保留在仓库。保持域名只有一行，不加协议、斜杠或路径。后台发布基于当前 Git 树，只修改内容和新资源。
- 修改前先看远端 main 是否有后台更新。发布时运行 npm run build、npm test、git diff --check，核对 docs/content/site.json 与 public/content/site.json 一致。保持前后台相对路径和现有仓库名。正常更新内容无需再改 DNS。
- 域名到期前检查 Porkbun 的续费状态、付款方式和联系邮箱。不要将域名续费或 DNS 变更纳入常规网站构建。
- 排障先查 GitHub Pages 域名检查、证书、Pages 工作流，再检查网站 JS/CSS 和 JSON。保留验证 TXT。域名如需移出，先取消指向 Pages 的 DNS，再解除绑定，避免留下悬空记录。
- 官方资料见 [GitHub 自定义域名](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) 和 [域名验证](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages)。
