import{Ct as e,D as t,Dt as n,Ft as r,N as i,Ot as a,Pt as o,Rt as s,Tt as c,W as l,X as u,Z as d,_t as f,bt as p,dt as m,et as h,gt as g,jt as _,nt as v,ot as y,rt as b,st as x,tt as S,ut as C,vt as w,xt as T,yt as E}from"./motion-nfOq14MK.js";import{a as D,i as O,n as ee}from"./ripple-iZGfwEI6.js";import{A as k,C as A,H as j,K as te,M as ne,R as re,W as M,Y as N,n as P,o as F,z as ie}from"./service-i9pcS2FN.js";import{t as I}from"./button-BolQHEoZ.js";import{a as ae,n as oe,o as L,t as se}from"./portal-Q2aj3OU4.js";import{d as R}from"./main-DXawXRRf.js";var ce=P.extend({name:`avatar`,style:`
    .p-avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: dt('avatar.width');
        height: dt('avatar.height');
        font-size: dt('avatar.font.size');
        background: dt('avatar.background');
        color: dt('avatar.color');
        border-radius: dt('avatar.border.radius');
    }

    .p-avatar-image {
        background: transparent;
    }

    .p-avatar-circle {
        border-radius: 50%;
    }

    .p-avatar-circle img {
        border-radius: 50%;
    }

    .p-avatar-icon {
        font-size: dt('avatar.icon.size');
        width: dt('avatar.icon.size');
        height: dt('avatar.icon.size');
    }

    .p-avatar img {
        width: 100%;
        height: 100%;
    }

    .p-avatar-lg {
        width: dt('avatar.lg.width');
        height: dt('avatar.lg.width');
        font-size: dt('avatar.lg.font.size');
    }

    .p-avatar-lg .p-avatar-icon {
        font-size: dt('avatar.lg.icon.size');
        width: dt('avatar.lg.icon.size');
        height: dt('avatar.lg.icon.size');
    }

    .p-avatar-xl {
        width: dt('avatar.xl.width');
        height: dt('avatar.xl.width');
        font-size: dt('avatar.xl.font.size');
    }

    .p-avatar-xl .p-avatar-icon {
        font-size: dt('avatar.xl.icon.size');
        width: dt('avatar.xl.icon.size');
        height: dt('avatar.xl.icon.size');
    }

    .p-avatar-group {
        display: flex;
        align-items: center;
    }

    .p-avatar-group .p-avatar + .p-avatar {
        margin-inline-start: dt('avatar.group.offset');
    }

    .p-avatar-group .p-avatar {
        border: 2px solid dt('avatar.group.border.color');
    }

    .p-avatar-group .p-avatar-lg + .p-avatar-lg {
        margin-inline-start: dt('avatar.lg.group.offset');
    }

    .p-avatar-group .p-avatar-xl + .p-avatar-xl {
        margin-inline-start: dt('avatar.xl.group.offset');
    }
`,classes:{root:function(e){var t=e.props;return[`p-avatar p-component`,{"p-avatar-image":t.image!=null,"p-avatar-circle":t.shape===`circle`,"p-avatar-lg":t.size===`large`,"p-avatar-xl":t.size===`xlarge`}]},label:`p-avatar-label`,icon:`p-avatar-icon`}}),le={name:`BaseAvatar`,extends:O,props:{label:{type:String,default:null},icon:{type:String,default:null},image:{type:String,default:null},size:{type:String,default:`normal`},shape:{type:String,default:`square`},ariaLabelledby:{type:String,default:null},ariaLabel:{type:String,default:null}},style:ce,provide:function(){return{$pcAvatar:this,$parentInstance:this}}};function z(e){"@babel/helpers - typeof";return z=typeof Symbol==`function`&&typeof Symbol.iterator==`symbol`?function(e){return typeof e}:function(e){return e&&typeof Symbol==`function`&&e.constructor===Symbol&&e!==Symbol.prototype?`symbol`:typeof e},z(e)}function B(e,t,n){return(t=V(t))in e?Object.defineProperty(e,t,{value:n,enumerable:!0,configurable:!0,writable:!0}):e[t]=n,e}function V(e){var t=H(e,`string`);return z(t)==`symbol`?t:t+``}function H(e,t){if(z(e)!=`object`||!e)return e;var n=e[Symbol.toPrimitive];if(n!==void 0){var r=n.call(e,t);if(z(r)!=`object`)return r;throw TypeError(`@@toPrimitive must return a primitive value.`)}return(t===`string`?String:Number)(e)}var U={name:`Avatar`,extends:le,inheritAttrs:!1,emits:[`error`],methods:{onError:function(e){this.$emit(`error`,e)}},computed:{dataP:function(){return D(B(B({},this.shape,this.shape),this.size,this.size))}}},W=[`aria-labelledby`,`aria-label`,`data-p`],ue=[`data-p`],de=[`data-p`],fe=[`src`,`alt`,`data-p`];U.render=function(e,t,n,i,a,o){return g(),b(`div`,m({class:e.cx(`root`),"aria-labelledby":e.ariaLabelledby,"aria-label":e.ariaLabel},e.ptmi(`root`),{"data-p":o.dataP}),[w(e.$slots,`default`,{},function(){return[e.label?(g(),b(`span`,m({key:0,class:e.cx(`label`)},e.ptm(`label`),{"data-p":o.dataP}),s(e.label),17,ue)):e.$slots.icon?(g(),S(T(e.$slots.icon),{key:1,class:r(e.cx(`icon`))},null,8,[`class`])):e.icon?(g(),b(`span`,m({key:2,class:[e.cx(`icon`),e.icon]},e.ptm(`icon`),{"data-p":o.dataP}),null,16,de)):e.image?(g(),b(`img`,m({key:3,src:e.image,alt:e.ariaLabel,onError:t[0]||=function(){return o.onError&&o.onError.apply(o,arguments)}},e.ptm(`image`),{"data-p":o.dataP}),null,16,fe)):v(``,!0)]})],16,W)};var pe=P.extend({name:`focustrap-directive`}),me=ee.extend({style:pe});function G(e){"@babel/helpers - typeof";return G=typeof Symbol==`function`&&typeof Symbol.iterator==`symbol`?function(e){return typeof e}:function(e){return e&&typeof Symbol==`function`&&e.constructor===Symbol&&e!==Symbol.prototype?`symbol`:typeof e},G(e)}function K(e,t){var n=Object.keys(e);if(Object.getOwnPropertySymbols){var r=Object.getOwnPropertySymbols(e);t&&(r=r.filter(function(t){return Object.getOwnPropertyDescriptor(e,t).enumerable})),n.push.apply(n,r)}return n}function q(e){for(var t=1;t<arguments.length;t++){var n=arguments[t]==null?{}:arguments[t];t%2?K(Object(n),!0).forEach(function(t){he(e,t,n[t])}):Object.getOwnPropertyDescriptors?Object.defineProperties(e,Object.getOwnPropertyDescriptors(n)):K(Object(n)).forEach(function(t){Object.defineProperty(e,t,Object.getOwnPropertyDescriptor(n,t))})}return e}function he(e,t,n){return(t=ge(t))in e?Object.defineProperty(e,t,{value:n,enumerable:!0,configurable:!0,writable:!0}):e[t]=n,e}function ge(e){var t=_e(e,`string`);return G(t)==`symbol`?t:t+``}function _e(e,t){if(G(e)!=`object`||!e)return e;var n=e[Symbol.toPrimitive];if(n!==void 0){var r=n.call(e,t);if(G(r)!=`object`)return r;throw TypeError(`@@toPrimitive must return a primitive value.`)}return(t===`string`?String:Number)(e)}var ve=me.extend(`focustrap`,{mounted:function(e,t){(t.value||{}).disabled||(this.createHiddenFocusableElements(e,t),this.bind(e,t),this.autoElementFocus(e,t)),e.setAttribute(`data-pd-focustrap`,!0),this.$el=e},updated:function(e,t){(t.value||{}).disabled&&this.unbind(e)},unmounted:function(e){this.unbind(e)},methods:{getComputedSelector:function(e){return`:not(.p-hidden-focusable):not([data-p-hidden-focusable="true"])${e??``}`},bind:function(e,t){var n=this,r=t.value||{},i=r.onFocusIn,a=r.onFocusOut;e.$_pfocustrap_mutationobserver=new MutationObserver(function(t){t.forEach(function(t){if(t.type===`childList`&&!e.contains(document.activeElement)){var r=function(t){var i=k(t)?k(t,n.getComputedSelector(e.$_pfocustrap_focusableselector))?t:N(e,n.getComputedSelector(e.$_pfocustrap_focusableselector)):N(t);return A(i)?i:t.nextSibling&&r(t.nextSibling)};j(r(t.nextSibling))}})}),e.$_pfocustrap_mutationobserver.disconnect(),e.$_pfocustrap_mutationobserver.observe(e,{childList:!0}),e.$_pfocustrap_focusinlistener=function(e){return i&&i(e)},e.$_pfocustrap_focusoutlistener=function(e){return a&&a(e)},e.addEventListener(`focusin`,e.$_pfocustrap_focusinlistener),e.addEventListener(`focusout`,e.$_pfocustrap_focusoutlistener)},unbind:function(e){e.$_pfocustrap_mutationobserver&&e.$_pfocustrap_mutationobserver.disconnect(),e.$_pfocustrap_focusinlistener&&e.removeEventListener(`focusin`,e.$_pfocustrap_focusinlistener)&&(e.$_pfocustrap_focusinlistener=null),e.$_pfocustrap_focusoutlistener&&e.removeEventListener(`focusout`,e.$_pfocustrap_focusoutlistener)&&(e.$_pfocustrap_focusoutlistener=null)},autoFocus:function(e){this.autoElementFocus(this.$el,{value:q(q({},e),{},{autoFocus:!0})})},autoElementFocus:function(e,t){var n=t.value||{},r=n.autoFocusSelector,i=r===void 0?``:r,a=n.firstFocusableSelector,o=a===void 0?``:a,s=n.autoFocus,c=s!==void 0&&s,l=N(e,`[autofocus]${this.getComputedSelector(i)}`);c&&!l&&(l=N(e,this.getComputedSelector(o))),j(l)},onFirstHiddenElementFocus:function(e){var t,n=e.currentTarget,r=e.relatedTarget,i=r===n.$_pfocustrap_lasthiddenfocusableelement||!((t=this.$el)!=null&&t.contains(r))?N(n.parentElement,this.getComputedSelector(n.$_pfocustrap_focusableselector)):n.$_pfocustrap_lasthiddenfocusableelement;j(i)},onLastHiddenElementFocus:function(e){var t,n=e.currentTarget,r=e.relatedTarget,i=r===n.$_pfocustrap_firsthiddenfocusableelement||!((t=this.$el)!=null&&t.contains(r))?ne(n.parentElement,this.getComputedSelector(n.$_pfocustrap_focusableselector)):n.$_pfocustrap_firsthiddenfocusableelement;j(i)},createHiddenFocusableElements:function(e,t){var n=this,r=t.value||{},i=r.tabIndex,a=i===void 0?0:i,o=r.firstFocusableSelector,s=o===void 0?``:o,c=r.lastFocusableSelector,l=c===void 0?``:c,u=function(e){return re(`span`,{class:`p-hidden-accessible p-hidden-focusable`,tabIndex:a,role:`presentation`,"aria-hidden":!0,"data-p-hidden-accessible":!0,"data-p-hidden-focusable":!0,onFocus:e?.bind(n)})},d=u(this.onFirstHiddenElementFocus),f=u(this.onLastHiddenElementFocus);d.$_pfocustrap_lasthiddenfocusableelement=f,d.$_pfocustrap_focusableselector=s,d.setAttribute(`data-pc-section`,`firstfocusableelement`),f.$_pfocustrap_firsthiddenfocusableelement=d,f.$_pfocustrap_focusableselector=l,f.setAttribute(`data-pc-section`,`lastfocusableelement`),e.prepend(d),e.append(f)}}});function ye(){te({variableName:F(`scrollbar.width`).name})}function be(){M({variableName:F(`scrollbar.width`).name})}var xe=P.extend({name:`drawer`,style:`
    .p-drawer {
        display: flex;
        flex-direction: column;
        transform: translate3d(0px, 0px, 0px);
        position: relative;
        transition: transform 0.3s;
        background: dt('drawer.background');
        color: dt('drawer.color');
        border-style: solid;
        border-color: dt('drawer.border.color');
        box-shadow: dt('drawer.shadow');
    }

    .p-drawer-content {
        overflow-y: auto;
        flex-grow: 1;
        padding: dt('drawer.content.padding');
    }

    .p-drawer-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
        padding: dt('drawer.header.padding');
    }

    .p-drawer-footer {
        padding: dt('drawer.footer.padding');
    }

    .p-drawer-title {
        font-weight: dt('drawer.title.font.weight');
        font-size: dt('drawer.title.font.size');
    }

    .p-drawer-full .p-drawer {
        transition: none;
        transform: none;
        width: 100vw !important;
        height: 100vh !important;
        max-height: 100%;
        top: 0px !important;
        left: 0px !important;
        border-width: 1px;
    }

    .p-drawer-left .p-drawer-enter-active {
        animation: p-animate-drawer-enter-left 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }
    .p-drawer-left .p-drawer-leave-active {
        animation: p-animate-drawer-leave-left 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }

    .p-drawer-right .p-drawer-enter-active {
        animation: p-animate-drawer-enter-right 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }
    .p-drawer-right .p-drawer-leave-active {
        animation: p-animate-drawer-leave-right 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }

    .p-drawer-top .p-drawer-enter-active {
        animation: p-animate-drawer-enter-top 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }
    .p-drawer-top .p-drawer-leave-active {
        animation: p-animate-drawer-leave-top 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }

    .p-drawer-bottom .p-drawer-enter-active {
        animation: p-animate-drawer-enter-bottom 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }
    .p-drawer-bottom .p-drawer-leave-active {
        animation: p-animate-drawer-leave-bottom 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }

    .p-drawer-full .p-drawer-enter-active {
        animation: p-animate-drawer-enter-full 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }
    .p-drawer-full .p-drawer-leave-active {
        animation: p-animate-drawer-leave-full 0.5s cubic-bezier(0.32, 0.72, 0, 1);
    }
    
    .p-drawer-left .p-drawer {
        width: 20rem;
        height: 100%;
        border-inline-end-width: 1px;
    }

    .p-drawer-right .p-drawer {
        width: 20rem;
        height: 100%;
        border-inline-start-width: 1px;
    }

    .p-drawer-top .p-drawer {
        height: 10rem;
        width: 100%;
        border-block-end-width: 1px;
    }

    .p-drawer-bottom .p-drawer {
        height: 10rem;
        width: 100%;
        border-block-start-width: 1px;
    }

    .p-drawer-left .p-drawer-content,
    .p-drawer-right .p-drawer-content,
    .p-drawer-top .p-drawer-content,
    .p-drawer-bottom .p-drawer-content {
        width: 100%;
        height: 100%;
    }

    .p-drawer-open {
        display: flex;
    }

    .p-drawer-mask:dir(rtl) {
        flex-direction: row-reverse;
    }

    @keyframes p-animate-drawer-enter-left {
        from {
            transform: translate3d(-100%, 0px, 0px);
        }
    }

    @keyframes p-animate-drawer-leave-left {
        to {
            transform: translate3d(-100%, 0px, 0px);
        }
    }

    @keyframes p-animate-drawer-enter-right {
        from {
            transform: translate3d(100%, 0px, 0px);
        }
    }

    @keyframes p-animate-drawer-leave-right {
        to {
            transform: translate3d(100%, 0px, 0px);
        }
    }

    @keyframes p-animate-drawer-enter-top {
        from {
            transform: translate3d(0px, -100%, 0px);
        }
    }

    @keyframes p-animate-drawer-leave-top {
        to {
            transform: translate3d(0px, -100%, 0px);
        }
    }

    @keyframes p-animate-drawer-enter-bottom {
        from {
            transform: translate3d(0px, 100%, 0px);
        }
    }

    @keyframes p-animate-drawer-leave-bottom {
        to {
            transform: translate3d(0px, 100%, 0px);
        }
    }

    @keyframes p-animate-drawer-enter-full {
        from {
            opacity: 0;
            transform: scale(0.93);
        }
    }

    @keyframes p-animate-drawer-leave-full {
        to {
            opacity: 0;
            transform: scale(0.93);
        }
    }
`,classes:{mask:function(e){var t=e.instance,n=e.props,r=[`left`,`right`,`top`,`bottom`].find(function(e){return e===n.position});return[`p-drawer-mask`,{"p-overlay-mask p-overlay-mask-enter-active":n.modal,"p-drawer-open":t.containerVisible,"p-drawer-full":t.fullScreen},r?`p-drawer-${r}`:``]},root:function(e){return[`p-drawer p-component`,{"p-drawer-full":e.instance.fullScreen}]},header:`p-drawer-header`,title:`p-drawer-title`,pcCloseButton:`p-drawer-close-button`,content:`p-drawer-content`,footer:`p-drawer-footer`},inlineStyles:{mask:function(e){var t=e.position,n=e.modal;return{position:`fixed`,height:`100%`,width:`100%`,left:0,top:0,display:`flex`,justifyContent:t===`left`?`flex-start`:t===`right`?`flex-end`:`center`,alignItems:t===`top`?`flex-start`:t===`bottom`?`flex-end`:`center`,pointerEvents:n?`auto`:`none`}},root:{pointerEvents:`auto`}}}),Se={name:`BaseDrawer`,extends:O,props:{visible:{type:Boolean,default:!1},position:{type:String,default:`left`},header:{type:null,default:null},baseZIndex:{type:Number,default:0},autoZIndex:{type:Boolean,default:!0},dismissable:{type:Boolean,default:!0},showCloseIcon:{type:Boolean,default:!0},closeButtonProps:{type:Object,default:function(){return{severity:`secondary`,text:!0,rounded:!0}}},closeIcon:{type:String,default:void 0},modal:{type:Boolean,default:!0},blockScroll:{type:Boolean,default:!1},closeOnEscape:{type:Boolean,default:!0}},style:xe,provide:function(){return{$pcDrawer:this,$parentInstance:this}}};function J(e){"@babel/helpers - typeof";return J=typeof Symbol==`function`&&typeof Symbol.iterator==`symbol`?function(e){return typeof e}:function(e){return e&&typeof Symbol==`function`&&e.constructor===Symbol&&e!==Symbol.prototype?`symbol`:typeof e},J(e)}function Y(e,t,n){return(t=Ce(t))in e?Object.defineProperty(e,t,{value:n,enumerable:!0,configurable:!0,writable:!0}):e[t]=n,e}function Ce(e){var t=X(e,`string`);return J(t)==`symbol`?t:t+``}function X(e,t){if(J(e)!=`object`||!e)return e;var n=e[Symbol.toPrimitive];if(n!==void 0){var r=n.call(e,t);if(J(r)!=`object`)return r;throw TypeError(`@@toPrimitive must return a primitive value.`)}return(t===`string`?String:Number)(e)}var Z={name:`Drawer`,extends:Se,inheritAttrs:!1,emits:[`update:visible`,`show`,`after-show`,`hide`,`after-hide`,`before-hide`],data:function(){return{containerVisible:this.visible}},container:null,mask:null,content:null,headerContainer:null,footerContainer:null,closeButton:null,outsideClickListener:null,documentKeydownListener:null,watch:{dismissable:function(e){e&&!this.modal?this.bindOutsideClickListener():this.unbindOutsideClickListener()}},updated:function(){this.visible&&(this.containerVisible=this.visible)},beforeUnmount:function(){this.disableDocumentSettings(),this.mask&&this.autoZIndex&&L.clear(this.mask),this.container=null,this.mask=null},methods:{hide:function(){this.$emit(`update:visible`,!1)},onEnter:function(){this.$emit(`show`),this.focus(),this.bindDocumentKeyDownListener(),this.autoZIndex&&L.set(`modal`,this.mask,this.baseZIndex||this.$primevue.config.zIndex.modal)},onAfterEnter:function(){this.enableDocumentSettings(),this.$emit(`after-show`)},onBeforeLeave:function(){this.modal&&!this.isUnstyled&&ie(this.mask,`p-overlay-mask-leave-active`),this.$emit(`before-hide`)},onLeave:function(){this.$emit(`hide`)},onAfterLeave:function(){this.autoZIndex&&L.clear(this.mask),this.unbindDocumentKeyDownListener(),this.containerVisible=!1,this.disableDocumentSettings(),this.$emit(`after-hide`)},onMaskClick:function(e){this.dismissable&&this.modal&&this.mask===e.target&&this.hide()},focus:function(){var e=function(e){return e&&e.querySelector(`[autofocus]`)},t=this.$slots.header&&e(this.headerContainer);t||(t=this.$slots.default&&e(this.container),t||(t=this.$slots.footer&&e(this.footerContainer),t||=this.closeButton)),t&&j(t)},enableDocumentSettings:function(){this.dismissable&&!this.modal&&this.bindOutsideClickListener(),this.blockScroll&&ye()},disableDocumentSettings:function(){this.unbindOutsideClickListener(),this.blockScroll&&be()},onKeydown:function(e){e.code===`Escape`&&this.closeOnEscape&&this.hide()},containerRef:function(e){this.container=e},maskRef:function(e){this.mask=e},contentRef:function(e){this.content=e},headerContainerRef:function(e){this.headerContainer=e},footerContainerRef:function(e){this.footerContainer=e},closeButtonRef:function(e){this.closeButton=e?e.$el:void 0},bindDocumentKeyDownListener:function(){this.documentKeydownListener||(this.documentKeydownListener=this.onKeydown,document.addEventListener(`keydown`,this.documentKeydownListener))},unbindDocumentKeyDownListener:function(){this.documentKeydownListener&&=(document.removeEventListener(`keydown`,this.documentKeydownListener),null)},bindOutsideClickListener:function(){var e=this;this.outsideClickListener||(this.outsideClickListener=function(t){e.isOutsideClicked(t)&&e.hide()},document.addEventListener(`click`,this.outsideClickListener,!0))},unbindOutsideClickListener:function(){this.outsideClickListener&&=(document.removeEventListener(`click`,this.outsideClickListener,!0),null)},isOutsideClicked:function(e){return this.container&&!this.container.contains(e.target)}},computed:{fullScreen:function(){return this.position===`full`},closeAriaLabel:function(){return this.$primevue.config.locale.aria?this.$primevue.config.locale.aria.close:void 0},dataP:function(){return D(Y(Y(Y({"full-screen":this.position===`full`},this.position,this.position),`open`,this.containerVisible),`modal`,this.modal))}},directives:{focustrap:ve},components:{Button:I,Portal:se,TimesIcon:ae}},we=[`data-p`],Te=[`role`,`aria-modal`,`data-p`];Z.render=function(e,t,i,o,c,u){var f=E(`Button`),_=E(`Portal`),y=p(`focustrap`);return g(),S(_,null,{default:n(function(){return[c.containerVisible?(g(),b(`div`,m({key:0,ref:u.maskRef,onMousedown:t[0]||=function(){return u.onMaskClick&&u.onMaskClick.apply(u,arguments)},class:e.cx(`mask`),style:e.sx(`mask`,!0,{position:e.position,modal:e.modal}),"data-p":u.dataP},e.ptm(`mask`)),[x(l,m({name:`p-drawer`,onEnter:u.onEnter,onAfterEnter:u.onAfterEnter,onBeforeLeave:u.onBeforeLeave,onLeave:u.onLeave,onAfterLeave:u.onAfterLeave,appear:``},e.ptm(`transition`)),{default:n(function(){return[e.visible?a((g(),b(`div`,m({key:0,ref:u.containerRef,class:e.cx(`root`),style:e.sx(`root`),role:e.modal?`dialog`:`complementary`,"aria-modal":e.modal?!0:void 0,"data-p":u.dataP},e.ptmi(`root`)),[e.$slots.container?w(e.$slots,`container`,{key:0,closeCallback:u.hide}):(g(),b(d,{key:1},[h(`div`,m({ref:u.headerContainerRef,class:e.cx(`header`)},e.ptm(`header`)),[w(e.$slots,`header`,{class:r(e.cx(`title`))},function(){return[e.header?(g(),b(`div`,m({key:0,class:e.cx(`title`)},e.ptm(`title`)),s(e.header),17)):v(``,!0)]}),e.showCloseIcon?w(e.$slots,`closebutton`,{key:0,closeCallback:u.hide},function(){return[x(f,m({ref:u.closeButtonRef,type:`button`,class:e.cx(`pcCloseButton`),"aria-label":u.closeAriaLabel,unstyled:e.unstyled,onClick:u.hide},e.closeButtonProps,{pt:e.ptm(`pcCloseButton`),"data-pc-group-section":`iconcontainer`}),{icon:n(function(t){return[w(e.$slots,`closeicon`,{},function(){return[(g(),S(T(e.closeIcon?`span`:`TimesIcon`),m({class:[e.closeIcon,t.class]},e.ptm(`pcCloseButton`).icon),null,16,[`class`]))]})]}),_:3},16,[`class`,`aria-label`,`unstyled`,`onClick`,`pt`])]}):v(``,!0)],16),h(`div`,m({ref:u.contentRef,class:e.cx(`content`)},e.ptm(`content`)),[w(e.$slots,`default`)],16),e.$slots.footer?(g(),b(`div`,m({key:0,ref:u.footerContainerRef,class:e.cx(`footer`)},e.ptm(`footer`)),[w(e.$slots,`footer`)],16)):v(``,!0)],64))],16,Te)),[[y]]):v(``,!0)]}),_:3},16,[`onEnter`,`onAfterEnter`,`onBeforeLeave`,`onLeave`,`onAfterLeave`])],16,we)):v(``,!0)]}),_:3})};var Ee=P.extend({name:`toolbar`,style:`
    .p-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        padding: dt('toolbar.padding');
        background: dt('toolbar.background');
        border: 1px solid dt('toolbar.border.color');
        color: dt('toolbar.color');
        border-radius: dt('toolbar.border.radius');
        gap: dt('toolbar.gap');
    }

    .p-toolbar-start,
    .p-toolbar-center,
    .p-toolbar-end {
        display: flex;
        align-items: center;
    }
`,classes:{root:`p-toolbar p-component`,start:`p-toolbar-start`,center:`p-toolbar-center`,end:`p-toolbar-end`}}),Q={name:`Toolbar`,extends:{name:`BaseToolbar`,extends:O,props:{ariaLabelledby:{type:String,default:null}},style:Ee,provide:function(){return{$pcToolbar:this,$parentInstance:this}}},inheritAttrs:!1},De=[`aria-labelledby`];Q.render=function(e,t,n,r,i,a){return g(),b(`div`,m({class:e.cx(`root`),role:`toolbar`,"aria-labelledby":e.ariaLabelledby},e.ptmi(`root`)),[h(`div`,m({class:e.cx(`start`)},e.ptm(`start`)),[w(e.$slots,`start`)],16),h(`div`,m({class:e.cx(`center`)},e.ptm(`center`)),[w(e.$slots,`center`)],16),h(`div`,m({class:e.cx(`end`)},e.ptm(`end`)),[w(e.$slots,`end`)],16)],16,De)};var $={__name:`StudioNavigation`,props:{activePage:String,unread:Number},emits:[`navigate`],setup(e){let t=[`home`,`catalog`,`schedule`,`library`,`favorites`,`notifications`];return(n,r)=>(g(),b(`nav`,{class:`studio-nav`,"aria-label":`Разделы`,onClick:r[0]||=e=>n.$emit(`navigate`)},[(g(),b(d,null,f(t,t=>x(R,{key:t,name:t,active:e.activePage===t,unread:e.unread},null,8,[`name`,`active`,`unread`])),64)),x(R,{name:`settings`,active:e.activePage===`settings`,"full-label":``},null,8,[`active`])]))}},Oe={class:`studio-sidebar`},ke={key:1},Ae={__name:`StudioHeader`,props:C({activePage:String,account:Object,unread:Number},{modelValue:{type:String,required:!0},modelModifiers:{}}),emits:C([`search`,`input`],[`update:modelValue`]),setup(r){let a=r,s=e(r,`modelValue`),l=_(!1);return c(()=>a.activePage,()=>{l.value=!1}),(e,a)=>(g(),b(d,null,[h(`aside`,Oe,[a[6]||=h(`a`,{class:`studio-brand`,href:`#`,"aria-label":`Yoru — главная`},[h(`img`,{src:`/logo.svg`,alt:``,width:`30`,height:`33`}),h(`span`,null,[y(`Yoru `),h(`small`,null,`Студия`)])],-1),x($,{"active-page":r.activePage,unread:r.unread},null,8,[`active-page`,`unread`])]),x(o(Q),{class:`studio-toolbar`},{start:n(()=>[x(o(I),{class:`studio-open-nav`,severity:`secondary`,text:``,"aria-label":`Открыть разделы`,onClick:a[0]||=e=>l.value=!0},{default:n(()=>[...a[7]||=[h(`svg`,{viewBox:`0 0 24 24`,width:`22`,height:`22`,fill:`none`,stroke:`currentColor`,"stroke-width":`2`,"aria-hidden":`true`},[h(`path`,{d:`M4 6h16M4 12h16M4 18h16`})],-1)]]),_:1}),h(`form`,{class:`studio-search`,role:`search`,onSubmit:a[3]||=u(t=>e.$emit(`search`),[`prevent`])},[a[9]||=h(`label`,{class:`sr`,for:`q`},`Поиск аниме`,-1),x(o(oe),{id:`q`,modelValue:s.value,"onUpdate:modelValue":[a[1]||=e=>s.value=e,a[2]||=t=>e.$emit(`input`)],autocomplete:`off`,type:`search`,placeholder:`Поиск аниме`},null,8,[`modelValue`]),x(o(I),{type:`submit`,severity:`secondary`,text:``,"aria-label":`Искать`},{default:n(()=>[...a[8]||=[h(`svg`,{viewBox:`0 0 24 24`,width:`18`,height:`18`,fill:`none`,stroke:`currentColor`,"stroke-width":`2`,"aria-hidden":`true`},[h(`circle`,{cx:`11`,cy:`11`,r:`7`}),h(`path`,{d:`m20 20-4-4`})],-1)]]),_:1})],32)]),end:n(()=>[x(o(I),{as:`a`,href:r.account?`#settings`:`/auth/shikimori/login`,severity:`secondary`,text:``,"aria-label":r.account?`Аккаунт`:`Войти через Shikimori`,class:`studio-account`},{default:n(()=>[r.account?(g(),S(o(U),{key:0,image:r.account.avatar?o(t)(r.account.avatar,o(i).shikiOrigin):void 0,label:r.account.avatar?void 0:(r.account.nickname?.[0]||`Y`).toUpperCase(),shape:`circle`},null,8,[`image`,`label`])):(g(),b(`span`,ke,`Войти`))]),_:1},8,[`href`,`aria-label`])]),_:1}),x(o(Z),{visible:l.value,"onUpdate:visible":a[5]||=e=>l.value=e,class:`studio-drawer`,header:`Yoru Студия`},{default:n(()=>[x($,{"active-page":r.activePage,unread:r.unread,onNavigate:a[4]||=e=>l.value=!1},null,8,[`active-page`,`unread`])]),_:1},8,[`visible`])],64))}};export{Ae as default};