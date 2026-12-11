# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-10 · 页脚和联系页的邮箱 support@easyfaceswap.com 是设计阶段填的占位地址，上线前必须换成站长真实收件的地址，并由测试确认信件能到。 — why: 站长原则要求每页页脚显示联系邮箱且实测可达；设计阶段没有拿到真实地址。 (from run_a10cc420-7b3-design)
- 2026-12-10 · PRD 的第一条工具承诺句有 242 个字符，超过工具规格 jtbd 上限 240，且要求逐字照抄；设计检查因此一直报 tool-spec-promise-overlong。需要把 lib/site-config.json 里的 toolPromises[0] 和 face-swap-single 的 jtbd 同步改成同一句不超过 240 字符，多出的细节移进页面文案。 — why: check_design 的唯一残留失败；修复位置在站点配置文件，设计阶段无法修改。 (from run_9dbf9f9f-4e7-design)

## Lessons
- 2026-12-11 · A finished face swap must set data-state to done on section.ss-tool and on [data-tool-output]. ToolFrame only accepts success or result and rewrites result to success, which the sample-swap probe rejects. A no-face photo — why: sample-swap failed on data-state success, and the no-face sample failed because the primary stayed disabled after the file was chosen. The build check passed once both were fixed. (from run_95bd1565-fea)
- 2026-12-11 · Production analytics tags load only from a use client layout component that returns null and appends scripts in useEffect when NEXT_PUBLIC_BUILD_ENV is production, reading siteConfig.analyticsTags. Ids stay in config, ne — why: Shipsite updates analyticsTags from the owner's settings; a later id change must not need a code change, and preview builds must never load the tags. (from run_69ac3990-39c)
- 2026-12-11 · Pricing comparison tables stack under 640px (display:block plus data-plan); “Sign-in needed” stays nowrap. A lines count from cell height is not a wrap. FAQ style is judged on details, not the Menu control. Plan cards us — why: Post-launch findings on /pricing/: a height/line-height “lines” check falsely said the label wrapped, and section-level FAQ probes mixed in the nav Menu. (from run_a7cefe40-23e)
- 2026-12-10 · 首页草稿必须用布局套件的 ss-tool-body[data-split] > ss-tool-part 写工具，结果放右栏与输入并排；自己写的 div 直接塞进 .ss-tool 会被套件压成窄条。主按钮文字用随 data-state 切换的 span，不靠脚本。 — why: 本轮渲染实测：工具卡被压窄，working/done 时刻结果落到 1440×900 与 390 首屏之外。 (from run_a10cc420-7b3-design)
- 2026-12-10 · 首页首屏实测：两张图读入后上传槽若保持空态高度，结果会落到 1440×900 和手机首屏之外；主按钮文字必须随状态变化（Add both photos → Swap faces → Cancel），页眉在 390 宽要用一个菜单按钮。 — why: render_draft 在 filled、working、done 三个时刻量到结果在首屏外、按钮文字不变、导航溢出，这三项是阻断级检查。 (from run_717f486a-640)
