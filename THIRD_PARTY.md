# Third-party acknowledgements

The components in `src/components/ui.jsx` adapt the MIT-licensed shadcn/ui Radix registry. They retain the source component composition, keyboard behavior and state dependencies. Tailwind classes were replaced by the site's CSS.

| Component | Registry source | Usage |
|---|---|---|
| Button | [button.tsx](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/radix/ui/button.tsx) | Public actions and editor actions |
| Separator | [separator.tsx](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/radix/ui/separator.tsx) | Divider below the public masthead |
| Dialog | [dialog.tsx](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/radix/ui/dialog.tsx) | Project detail |
| Toggle group | [toggle-group.tsx](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/radix/ui/toggle-group.tsx) | Work labels and output filters |
| Tabs | [tabs.tsx](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/radix/ui/tabs.tsx) | Editor panel navigation |
| Input | [input.tsx](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/radix/ui/input.tsx) | Form inputs |
| Switch | [switch.tsx](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/radix/ui/switch.tsx) | Editor and preview switches |

UI icons use Lucide. The on-demand image light uses Three.js (MIT). Simplified Chinese fallback uses OpenCC.js. Instrument Serif, DM Sans and IBM Plex Mono are distributed under the SIL Open Font License. The built output includes the license notices.

## shadcn/ui license

MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Self-hosted variable fonts and scrolling

The build includes locally hosted WOFF2 files from the pinned Fontsource packages. The browser selects ranges from the full distributions. The original SIL Open Font License notices are copied into both public/licenses and docs/licenses.

- [Noto Serif](public/licenses/noto-serif.txt), [Noto Serif SC](public/licenses/noto-serif-sc.txt), [Noto Serif TC](public/licenses/noto-serif-tc.txt)
- [Noto Sans SC](public/licenses/noto-sans-sc.txt), [Noto Sans TC](public/licenses/noto-sans-tc.txt)
- [Lenis](public/licenses/lenis.txt) for smooth scrolling, MIT

## LBW Ming 85 SemiBold (derived from GenKiMin2 TC SemiBold 2.100)

Chinese titles use [ZeoSeven 924](https://fonts.zeoseven.com/items/924/) under the [SIL Open Font License 1.1](public/licenses/genki.txt).
The self-hosted [SemiBold subsets](https://fontsapi.zeoseven.com/924/semi-bold/result.css) were renamed and rebuilt with horizontal outlines, advances and positioning at 85%. The modified WOFF2 files retain weight 600 and the original Unicode ranges.
