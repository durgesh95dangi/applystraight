# Historical document: docs/THIRD_PARTY_NOTICES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](THIRD_PARTY_NOTICES.md.original.txt).

---

# Normalization data and dependency notices

The application uses npm dependencies under their published licenses. The lockfile fixes the installed versions. Runtime HTML sanitization uses sanitize-html (MIT), rule matching uses RE2JS (MIT), entity decoding uses entities (BSD-2-Clause), and country data uses i18n-iso-countries (MIT). Upstream licenses are distributed in the installed packages.

Country data: i18n-iso-countries 7.14.0, `codes.json` and English locale `langs/en.json`, https://github.com/michaelwittig/node-i18n-iso-countries. The package's user-assigned XK extension is excluded from standardized country resolution. Local country/region aliases do not make claims about visa eligibility or work authorization.

The initial DirectApply city/region alias dictionary is original curated configuration dedicated under CC0. It is a small starter dictionary, not an exhaustive geographic database.

## Country dataset license

The MIT License (MIT)

Copyright (c) 2016 widdix GmbH

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
