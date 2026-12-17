<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../assets/logo-dark.svg" />
  <img src="../../assets/logo-light.svg" alt="no-3am" width="320" />
</picture>

<h3>让你的 AI 编程助手像凌晨三点值班的工程师一样写代码</h3>

<p>
  <em>因为线上崩了 AI 继续睡觉，凌晨三点被叫醒的是你。</em><br />
  0 依赖确定性生产护栏 Hook、防幻觉包（Slopsquatting）扫描与 MCP 服务器，支持 12+ 编程 Agent。
</p>

<p>
  <a href="../../README.md">English</a> · <strong>简体中文</strong> · <a href="README.ja.md">日本語</a>
</p>

</div>
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-madireis-no-3am-1f826401/badge.svg)](https://www.tensorblock.co/mcp/servers/github-madireis-no-3am-1f826401)


## 快速开始

```bash
npx github:madireis/no-3am scan .
npx skills add madireis/no-3am
/plugin marketplace add madireis/no-3am
/plugin install no-3am@no-3am
```

自动拦截 12 类高危 AI 生产隐患（静默吞错、无超时请求、无 LIMIT 查询、锁表迁移、无限重试、硬编码密钥回退、SQL 拼接、未验签 Webhook、无限增长内存缓存、幻觉依赖包）。完整文档请看 [README.md](../../README.md)。
