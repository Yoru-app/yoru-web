import { P as PageMetadata_default } from './PageMetadata-BxsukJe2.mjs';
import { u as useRoute$1 } from '../virtual/entry.mjs';
import { defineComponent, mergeProps, unref, useSSRContext } from 'vue';
import { ssrRenderComponent } from 'vue/server-renderer';
import '../_/nitro.mjs';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import 'node:module';
import 'fnv1a-64';
import 'object-identity';
import 'nostics';
import '@vue/shared';
import 'nostics/formatters/ansi';
import '../routes/renderer.mjs';
import 'unhead/server';
import 'unhead/legacy';
import 'unhead/plugins';
import 'vue-bundle-renderer/runtime';
import 'devalue';
import 'vue-router';
import 'unhead/utils';

// app/pages/watch/[aid]/[eid].vue?vue&type=script&setup=true&lang.ts
var _eid__vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ defineComponent({
	__name: "[eid]",
	__ssrInlineRender: true,
	setup(__props) {
		const route = useRoute$1();
		return (_ctx, _push, _parent, _attrs) => {
			_push(ssrRenderComponent(PageMetadata_default, mergeProps({
				id: String(unref(route).params.aid),
				episode: String(unref(route).params.eid)
			}, _attrs), null, _parent));
		};
	}
});
// app/pages/watch/[aid]/[eid].vue
var _sfc_setup = _eid__vue_vue_type_script_setup_true_lang_default.setup;
_eid__vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = useSSRContext();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/watch/[aid]/[eid].vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var _eid__default = _eid__vue_vue_type_script_setup_true_lang_default;

export { _eid__default as default };
//# sourceMappingURL=_eid_-oXV8iWQk.mjs.map
