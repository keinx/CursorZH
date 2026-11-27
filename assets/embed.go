package assets

import _ "embed"

//go:embed cursorzh_hook.js
var HookJS []byte

//go:embed renderer_i18n.js
var RendererJS []byte

//go:embed dict_zh_cn.json
var DefaultDictJSON []byte

//go:embed vscode_zh_cn.json
var VscodeLangPackJSON []byte
