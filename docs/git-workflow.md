# Git 工作流（本机约定）

## git 在哪里
本机 PATH 里没有 git。使用看山工作台自带的 PortableGit：

```
C:\Users\lizhe\.box-agent-kanshan\box-agent-runtime\runtime\PortableGit\bin\git.exe
```

建议在当前 PowerShell 会话里先设一个别名：

```powershell
$git = 'C:\Users\lizhe\.box-agent-kanshan\box-agent-runtime\runtime\PortableGit\bin\git.exe'
& $git -C 'D:\ChatGPT\知乎' status
```

## 仓库
- 位置：`D:\ChatGPT\知乎\.git`，主分支 `master`
- 远端：暂无（需要时再加 `origin`）
- 提交身份：LoneySnow <Loneysnow684@gmail.com>
- 关键标签：`baseline-2026-12-02`（接入 Dia 之前的历史基线）

## 提交约定
沿用已有历史的前缀风格，一次改动一个 commit：

| 前缀 | 用途 |
| --- | --- |
| `feat:` | 新功能 |
| `fix:` | 修 bug |
| `refactor:` | 不改行为的结构调整 |
| `docs:` | 文档 |
| `chore:` | 构建、依赖、忽略规则 |
| `revert:` | 回滚（由 `git revert` 自动生成） |

`AGENTS.md` 的硬规则：**每次改动必须 commit，且测试全部通过后才算交付**。

## 不要提交的东西
`.gitignore` 已覆盖：`node_modules/`、`dist/`、`dist-standalone/`、`.vite/`、`coverage/`、`.runtime/`、`.env`、`.env.*`。

- `.env` 里有 `ZHIHU_ACCESS_SECRET` 和 `DEEPSEEK_API_KEY`，**永远不入库**。
- `.runtime/` 是运行期文件（node、部署包、日志、备份 bundle），不入库。

## 常用操作
```powershell
& $git -C 'D:\ChatGPT\知乎' status --short
& $git -C 'D:\ChatGPT\知乎' add -A
& $git -C 'D:\ChatGPT\知乎' commit -m "feat: ..."
& $git -C 'D:\ChatGPT\知乎' log --oneline -10
& $git -C 'D:\ChatGPT\知乎' tag -a v0.4 -m "..."     # 打版本标记
```

## 备份
```powershell
& $git -C 'D:\ChatGPT\知乎' bundle create '.runtime\repo-backup.bundle' --all
```

## 推到 GitHub / Gitee（待办）
比赛"选交加分"项需要可访问的仓库链接。等账号确定后：

```powershell
& $git -C 'D:\ChatGPT\知乎' remote add origin <仓库地址>
& $git -C 'D:\ChatGPT\知乎' push -u origin master --tags
```

注意：比赛规则写了「已公开发布的项目不得参赛」。**提交前保持私有**，等 12/07 10:00 提交完成后再决定是否公开，避免被判定为"已发布项目"。
