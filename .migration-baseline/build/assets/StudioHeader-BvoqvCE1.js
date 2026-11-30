import{c as s,d,a7 as p,ar as u,t as U,E as x,D as q,an as Z,B as k,as as A,at as X,a6 as y,G as f,af as _,b as ee,F as j,f as l,r as te,au as ne,w as ae,W as re,u as h,i as oe,s as ie,ao as se,av as T,e as le}from"./hscroll-C9KphtI9.js";import{s as I,f as Y,B as ue}from"./index-CqhzWsDF.js";import{B,L as de,b as L,v as S,U as ce,I as K,s as fe,d as pe,r as W,a as me,W as be}from"./index-C7y7zSWg.js";import{s as F}from"./index-DHHkA8ED.js";import{s as ve,a as he,x as z,b as ye}from"./index-D-GzfUfL.js";import{N as R}from"./main-Cq2Ko3bL.js";import"./index-DaBEqBFT.js";import"./index-DUqMr4Aj.js";var ge=`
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
`,we={root:function(t){var n=t.props;return["p-avatar p-component",{"p-avatar-image":n.image!=null,"p-avatar-circle":n.shape==="circle","p-avatar-lg":n.size==="large","p-avatar-xl":n.size==="xlarge"}]},label:"p-avatar-label",icon:"p-avatar-icon"},ke=B.extend({name:"avatar",style:ge,classes:we}),$e={name:"BaseAvatar",extends:I,props:{label:{type:String,default:null},icon:{type:String,default:null},image:{type:String,default:null},size:{type:String,default:"normal"},shape:{type:String,default:"square"},ariaLabelledby:{type:String,default:null},ariaLabel:{type:String,default:null}},style:ke,provide:function(){return{$pcAvatar:this,$parentInstance:this}}};function C(e){"@babel/helpers - typeof";return C=typeof Symbol=="function"&&typeof Symbol.iterator=="symbol"?function(t){return typeof t}:function(t){return t&&typeof Symbol=="function"&&t.constructor===Symbol&&t!==Symbol.prototype?"symbol":typeof t},C(e)}function N(e,t,n){return(t=Se(t))in e?Object.defineProperty(e,t,{value:n,enumerable:!0,configurable:!0,writable:!0}):e[t]=n,e}function Se(e){var t=Le(e,"string");return C(t)=="symbol"?t:t+""}function Le(e,t){if(C(e)!="object"||!e)return e;var n=e[Symbol.toPrimitive];if(n!==void 0){var r=n.call(e,t);if(C(r)!="object")return r;throw new TypeError("@@toPrimitive must return a primitive value.")}return(t==="string"?String:Number)(e)}var G={name:"Avatar",extends:$e,inheritAttrs:!1,emits:["error"],methods:{onError:function(t){this.$emit("error",t)}},computed:{dataP:function(){return Y(N(N({},this.shape,this.shape),this.size,this.size))}}},Ce=["aria-labelledby","aria-label","data-p"],Ee=["data-p"],Pe=["data-p"],Fe=["src","alt","data-p"];function xe(e,t,n,r,o,a){return s(),d("div",u({class:e.cx("root"),"aria-labelledby":e.ariaLabelledby,"aria-label":e.ariaLabel},e.ptmi("root"),{"data-p":a.dataP}),[p(e.$slots,"default",{},function(){return[e.label?(s(),d("span",u({key:0,class:e.cx("label")},e.ptm("label"),{"data-p":a.dataP}),U(e.label),17,Ee)):e.$slots.icon?(s(),x(Z(e.$slots.icon),{key:1,class:q(e.cx("icon"))},null,8,["class"])):e.icon?(s(),d("span",u({key:2,class:[e.cx("icon"),e.icon]},e.ptm("icon"),{"data-p":a.dataP}),null,16,Pe)):e.image?(s(),d("img",u({key:3,src:e.image,alt:e.ariaLabel,onError:t[0]||(t[0]=function(){return a.onError&&a.onError.apply(a,arguments)})},e.ptm("image"),{"data-p":a.dataP}),null,16,Fe)):k("",!0)]})],16,Ce)}G.render=xe;var Be=B.extend({name:"focustrap-directive"}),Oe=ue.extend({style:Be});function E(e){"@babel/helpers - typeof";return E=typeof Symbol=="function"&&typeof Symbol.iterator=="symbol"?function(t){return typeof t}:function(t){return t&&typeof Symbol=="function"&&t.constructor===Symbol&&t!==Symbol.prototype?"symbol":typeof t},E(e)}function V(e,t){var n=Object.keys(e);if(Object.getOwnPropertySymbols){var r=Object.getOwnPropertySymbols(e);t&&(r=r.filter(function(o){return Object.getOwnPropertyDescriptor(e,o).enumerable})),n.push.apply(n,r)}return n}function M(e){for(var t=1;t<arguments.length;t++){var n=arguments[t]!=null?arguments[t]:{};t%2?V(Object(n),!0).forEach(function(r){ze(e,r,n[r])}):Object.getOwnPropertyDescriptors?Object.defineProperties(e,Object.getOwnPropertyDescriptors(n)):V(Object(n)).forEach(function(r){Object.defineProperty(e,r,Object.getOwnPropertyDescriptor(n,r))})}return e}function ze(e,t,n){return(t=De(t))in e?Object.defineProperty(e,t,{value:n,enumerable:!0,configurable:!0,writable:!0}):e[t]=n,e}function De(e){var t=je(e,"string");return E(t)=="symbol"?t:t+""}function je(e,t){if(E(e)!="object"||!e)return e;var n=e[Symbol.toPrimitive];if(n!==void 0){var r=n.call(e,t);if(E(r)!="object")return r;throw new TypeError("@@toPrimitive must return a primitive value.")}return(t==="string"?String:Number)(e)}var Ie=Oe.extend("focustrap",{mounted:function(t,n){var r=n.value||{},o=r.disabled;o||(this.createHiddenFocusableElements(t,n),this.bind(t,n),this.autoElementFocus(t,n)),t.setAttribute("data-pd-focustrap",!0),this.$el=t},updated:function(t,n){var r=n.value||{},o=r.disabled;o&&this.unbind(t)},unmounted:function(t){this.unbind(t)},methods:{getComputedSelector:function(t){return':not(.p-hidden-focusable):not([data-p-hidden-focusable="true"])'.concat(t??"")},bind:function(t,n){var r=this,o=n.value||{},a=o.onFocusIn,i=o.onFocusOut;t.$_pfocustrap_mutationobserver=new MutationObserver(function(c){c.forEach(function(m){if(m.type==="childList"&&!t.contains(document.activeElement)){var b=function(v){var g=K(v)?K(v,r.getComputedSelector(t.$_pfocustrap_focusableselector))?v:S(t,r.getComputedSelector(t.$_pfocustrap_focusableselector)):S(v);return fe(g)?g:v.nextSibling&&b(v.nextSibling)};L(b(m.nextSibling))}})}),t.$_pfocustrap_mutationobserver.disconnect(),t.$_pfocustrap_mutationobserver.observe(t,{childList:!0}),t.$_pfocustrap_focusinlistener=function(c){return a&&a(c)},t.$_pfocustrap_focusoutlistener=function(c){return i&&i(c)},t.addEventListener("focusin",t.$_pfocustrap_focusinlistener),t.addEventListener("focusout",t.$_pfocustrap_focusoutlistener)},unbind:function(t){t.$_pfocustrap_mutationobserver&&t.$_pfocustrap_mutationobserver.disconnect(),t.$_pfocustrap_focusinlistener&&t.removeEventListener("focusin",t.$_pfocustrap_focusinlistener)&&(t.$_pfocustrap_focusinlistener=null),t.$_pfocustrap_focusoutlistener&&t.removeEventListener("focusout",t.$_pfocustrap_focusoutlistener)&&(t.$_pfocustrap_focusoutlistener=null)},autoFocus:function(t){this.autoElementFocus(this.$el,{value:M(M({},t),{},{autoFocus:!0})})},autoElementFocus:function(t,n){var r=n.value||{},o=r.autoFocusSelector,a=o===void 0?"":o,i=r.firstFocusableSelector,c=i===void 0?"":i,m=r.autoFocus,b=m===void 0?!1:m,w=S(t,"[autofocus]".concat(this.getComputedSelector(a)));b&&!w&&(w=S(t,this.getComputedSelector(c))),L(w)},onFirstHiddenElementFocus:function(t){var n,r=t.currentTarget,o=t.relatedTarget,a=o===r.$_pfocustrap_lasthiddenfocusableelement||!((n=this.$el)!==null&&n!==void 0&&n.contains(o))?S(r.parentElement,this.getComputedSelector(r.$_pfocustrap_focusableselector)):r.$_pfocustrap_lasthiddenfocusableelement;L(a)},onLastHiddenElementFocus:function(t){var n,r=t.currentTarget,o=t.relatedTarget,a=o===r.$_pfocustrap_firsthiddenfocusableelement||!((n=this.$el)!==null&&n!==void 0&&n.contains(o))?de(r.parentElement,this.getComputedSelector(r.$_pfocustrap_focusableselector)):r.$_pfocustrap_firsthiddenfocusableelement;L(a)},createHiddenFocusableElements:function(t,n){var r=this,o=n.value||{},a=o.tabIndex,i=a===void 0?0:a,c=o.firstFocusableSelector,m=c===void 0?"":c,b=o.lastFocusableSelector,w=b===void 0?"":b,v=function(O){return ce("span",{class:"p-hidden-accessible p-hidden-focusable",tabIndex:i,role:"presentation","aria-hidden":!0,"data-p-hidden-accessible":!0,"data-p-hidden-focusable":!0,onFocus:O==null?void 0:O.bind(r)})},g=v(this.onFirstHiddenElementFocus),$=v(this.onLastHiddenElementFocus);g.$_pfocustrap_lasthiddenfocusableelement=$,g.$_pfocustrap_focusableselector=m,g.setAttribute("data-pc-section","firstfocusableelement"),$.$_pfocustrap_firsthiddenfocusableelement=g,$.$_pfocustrap_focusableselector=w,$.setAttribute("data-pc-section","lastfocusableelement"),t.prepend(g),t.append($)}}});function Ae(){me({variableName:W("scrollbar.width").name})}function Te(){pe({variableName:W("scrollbar.width").name})}var Ke=`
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
`,Re={mask:function(t){var n=t.position,r=t.modal;return{position:"fixed",height:"100%",width:"100%",left:0,top:0,display:"flex",justifyContent:n==="left"?"flex-start":n==="right"?"flex-end":"center",alignItems:n==="top"?"flex-start":n==="bottom"?"flex-end":"center",pointerEvents:r?"auto":"none"}},root:{pointerEvents:"auto"}},Ne={mask:function(t){var n=t.instance,r=t.props,o=["left","right","top","bottom"],a=o.find(function(i){return i===r.position});return["p-drawer-mask",{"p-overlay-mask p-overlay-mask-enter-active":r.modal,"p-drawer-open":n.containerVisible,"p-drawer-full":n.fullScreen},a?"p-drawer-".concat(a):""]},root:function(t){var n=t.instance;return["p-drawer p-component",{"p-drawer-full":n.fullScreen}]},header:"p-drawer-header",title:"p-drawer-title",pcCloseButton:"p-drawer-close-button",content:"p-drawer-content",footer:"p-drawer-footer"},Ve=B.extend({name:"drawer",style:Ke,classes:Ne,inlineStyles:Re}),Me={name:"BaseDrawer",extends:I,props:{visible:{type:Boolean,default:!1},position:{type:String,default:"left"},header:{type:null,default:null},baseZIndex:{type:Number,default:0},autoZIndex:{type:Boolean,default:!0},dismissable:{type:Boolean,default:!0},showCloseIcon:{type:Boolean,default:!0},closeButtonProps:{type:Object,default:function(){return{severity:"secondary",text:!0,rounded:!0}}},closeIcon:{type:String,default:void 0},modal:{type:Boolean,default:!0},blockScroll:{type:Boolean,default:!1},closeOnEscape:{type:Boolean,default:!0}},style:Ve,provide:function(){return{$pcDrawer:this,$parentInstance:this}}};function P(e){"@babel/helpers - typeof";return P=typeof Symbol=="function"&&typeof Symbol.iterator=="symbol"?function(t){return typeof t}:function(t){return t&&typeof Symbol=="function"&&t.constructor===Symbol&&t!==Symbol.prototype?"symbol":typeof t},P(e)}function D(e,t,n){return(t=He(t))in e?Object.defineProperty(e,t,{value:n,enumerable:!0,configurable:!0,writable:!0}):e[t]=n,e}function He(e){var t=Ue(e,"string");return P(t)=="symbol"?t:t+""}function Ue(e,t){if(P(e)!="object"||!e)return e;var n=e[Symbol.toPrimitive];if(n!==void 0){var r=n.call(e,t);if(P(r)!="object")return r;throw new TypeError("@@toPrimitive must return a primitive value.")}return(t==="string"?String:Number)(e)}var J={name:"Drawer",extends:Me,inheritAttrs:!1,emits:["update:visible","show","after-show","hide","after-hide","before-hide"],data:function(){return{containerVisible:this.visible}},container:null,mask:null,content:null,headerContainer:null,footerContainer:null,closeButton:null,outsideClickListener:null,documentKeydownListener:null,watch:{dismissable:function(t){t&&!this.modal?this.bindOutsideClickListener():this.unbindOutsideClickListener()}},updated:function(){this.visible&&(this.containerVisible=this.visible)},beforeUnmount:function(){this.disableDocumentSettings(),this.mask&&this.autoZIndex&&z.clear(this.mask),this.container=null,this.mask=null},methods:{hide:function(){this.$emit("update:visible",!1)},onEnter:function(){this.$emit("show"),this.focus(),this.bindDocumentKeyDownListener(),this.autoZIndex&&z.set("modal",this.mask,this.baseZIndex||this.$primevue.config.zIndex.modal)},onAfterEnter:function(){this.enableDocumentSettings(),this.$emit("after-show")},onBeforeLeave:function(){this.modal&&!this.isUnstyled&&be(this.mask,"p-overlay-mask-leave-active"),this.$emit("before-hide")},onLeave:function(){this.$emit("hide")},onAfterLeave:function(){this.autoZIndex&&z.clear(this.mask),this.unbindDocumentKeyDownListener(),this.containerVisible=!1,this.disableDocumentSettings(),this.$emit("after-hide")},onMaskClick:function(t){this.dismissable&&this.modal&&this.mask===t.target&&this.hide()},focus:function(){var t=function(o){return o&&o.querySelector("[autofocus]")},n=this.$slots.header&&t(this.headerContainer);n||(n=this.$slots.default&&t(this.container),n||(n=this.$slots.footer&&t(this.footerContainer),n||(n=this.closeButton))),n&&L(n)},enableDocumentSettings:function(){this.dismissable&&!this.modal&&this.bindOutsideClickListener(),this.blockScroll&&Ae()},disableDocumentSettings:function(){this.unbindOutsideClickListener(),this.blockScroll&&Te()},onKeydown:function(t){t.code==="Escape"&&this.closeOnEscape&&this.hide()},containerRef:function(t){this.container=t},maskRef:function(t){this.mask=t},contentRef:function(t){this.content=t},headerContainerRef:function(t){this.headerContainer=t},footerContainerRef:function(t){this.footerContainer=t},closeButtonRef:function(t){this.closeButton=t?t.$el:void 0},bindDocumentKeyDownListener:function(){this.documentKeydownListener||(this.documentKeydownListener=this.onKeydown,document.addEventListener("keydown",this.documentKeydownListener))},unbindDocumentKeyDownListener:function(){this.documentKeydownListener&&(document.removeEventListener("keydown",this.documentKeydownListener),this.documentKeydownListener=null)},bindOutsideClickListener:function(){var t=this;this.outsideClickListener||(this.outsideClickListener=function(n){t.isOutsideClicked(n)&&t.hide()},document.addEventListener("click",this.outsideClickListener,!0))},unbindOutsideClickListener:function(){this.outsideClickListener&&(document.removeEventListener("click",this.outsideClickListener,!0),this.outsideClickListener=null)},isOutsideClicked:function(t){return this.container&&!this.container.contains(t.target)}},computed:{fullScreen:function(){return this.position==="full"},closeAriaLabel:function(){return this.$primevue.config.locale.aria?this.$primevue.config.locale.aria.close:void 0},dataP:function(){return Y(D(D(D({"full-screen":this.position==="full"},this.position,this.position),"open",this.containerVisible),"modal",this.modal))}},directives:{focustrap:Ie},components:{Button:F,Portal:he,TimesIcon:ve}},qe=["data-p"],Ze=["role","aria-modal","data-p"];function Ye(e,t,n,r,o,a){var i=A("Button"),c=A("Portal"),m=X("focustrap");return s(),x(c,null,{default:y(function(){return[o.containerVisible?(s(),d("div",u({key:0,ref:a.maskRef,onMousedown:t[0]||(t[0]=function(){return a.onMaskClick&&a.onMaskClick.apply(a,arguments)}),class:e.cx("mask"),style:e.sx("mask",!0,{position:e.position,modal:e.modal}),"data-p":a.dataP},e.ptm("mask")),[f(_,u({name:"p-drawer",onEnter:a.onEnter,onAfterEnter:a.onAfterEnter,onBeforeLeave:a.onBeforeLeave,onLeave:a.onLeave,onAfterLeave:a.onAfterLeave,appear:""},e.ptm("transition")),{default:y(function(){return[e.visible?ee((s(),d("div",u({key:0,ref:a.containerRef,class:e.cx("root"),style:e.sx("root"),role:e.modal?"dialog":"complementary","aria-modal":e.modal?!0:void 0,"data-p":a.dataP},e.ptmi("root")),[e.$slots.container?p(e.$slots,"container",{key:0,closeCallback:a.hide}):(s(),d(j,{key:1},[l("div",u({ref:a.headerContainerRef,class:e.cx("header")},e.ptm("header")),[p(e.$slots,"header",{class:q(e.cx("title"))},function(){return[e.header?(s(),d("div",u({key:0,class:e.cx("title")},e.ptm("title")),U(e.header),17)):k("",!0)]}),e.showCloseIcon?p(e.$slots,"closebutton",{key:0,closeCallback:a.hide},function(){return[f(i,u({ref:a.closeButtonRef,type:"button",class:e.cx("pcCloseButton"),"aria-label":a.closeAriaLabel,unstyled:e.unstyled,onClick:a.hide},e.closeButtonProps,{pt:e.ptm("pcCloseButton"),"data-pc-group-section":"iconcontainer"}),{icon:y(function(b){return[p(e.$slots,"closeicon",{},function(){return[(s(),x(Z(e.closeIcon?"span":"TimesIcon"),u({class:[e.closeIcon,b.class]},e.ptm("pcCloseButton").icon),null,16,["class"]))]})]}),_:3},16,["class","aria-label","unstyled","onClick","pt"])]}):k("",!0)],16),l("div",u({ref:a.contentRef,class:e.cx("content")},e.ptm("content")),[p(e.$slots,"default")],16),e.$slots.footer?(s(),d("div",u({key:0,ref:a.footerContainerRef,class:e.cx("footer")},e.ptm("footer")),[p(e.$slots,"footer")],16)):k("",!0)],64))],16,Ze)),[[m]]):k("",!0)]}),_:3},16,["onEnter","onAfterEnter","onBeforeLeave","onLeave","onAfterLeave"])],16,qe)):k("",!0)]}),_:3})}J.render=Ye;var We=`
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
`,Ge={root:"p-toolbar p-component",start:"p-toolbar-start",center:"p-toolbar-center",end:"p-toolbar-end"},Je=B.extend({name:"toolbar",style:We,classes:Ge}),Qe={name:"BaseToolbar",extends:I,props:{ariaLabelledby:{type:String,default:null}},style:Je,provide:function(){return{$pcToolbar:this,$parentInstance:this}}},Q={name:"Toolbar",extends:Qe,inheritAttrs:!1},Xe=["aria-labelledby"];function _e(e,t,n,r,o,a){return s(),d("div",u({class:e.cx("root"),role:"toolbar","aria-labelledby":e.ariaLabelledby},e.ptmi("root")),[l("div",u({class:e.cx("start")},e.ptm("start")),[p(e.$slots,"start")],16),l("div",u({class:e.cx("center")},e.ptm("center")),[p(e.$slots,"center")],16),l("div",u({class:e.cx("end")},e.ptm("end")),[p(e.$slots,"end")],16)],16,Xe)}Q.render=_e;const H={__name:"StudioNavigation",props:{activePage:String,unread:Number},emits:["navigate"],setup(e){const t=["home","catalog","schedule","library","notifications"];return(n,r)=>(s(),d("nav",{class:"studio-nav","aria-label":"Разделы",onClick:r[0]||(r[0]=o=>n.$emit("navigate"))},[(s(),d(j,null,te(t,o=>f(R,{key:o,name:o,active:e.activePage===o,unread:e.unread},null,8,["name","active","unread"])),64)),f(R,{name:"settings",active:e.activePage==="settings","full-label":""},null,8,["active"])]))}},et={class:"studio-sidebar"},tt={key:1},ct={__name:"StudioHeader",props:T({activePage:String,account:Object,unread:Number},{modelValue:{type:String,required:!0},modelModifiers:{}}),emits:T(["search","input"],["update:modelValue"]),setup(e){const t=e,n=ne(e,"modelValue"),r=le(!1);return ae(()=>t.activePage,()=>{r.value=!1}),(o,a)=>(s(),d(j,null,[l("aside",et,[a[6]||(a[6]=l("a",{class:"studio-brand",href:"#","aria-label":"Yoru — главная"},[l("img",{src:"/logo.svg",alt:"",width:"30",height:"33"}),l("span",null,[re("Yoru "),l("small",null,"Студия")])],-1)),f(H,{"active-page":e.activePage,unread:e.unread},null,8,["active-page","unread"])]),f(h(Q),{class:"studio-toolbar"},{start:y(()=>[f(h(F),{class:"studio-open-nav",severity:"secondary",text:"","aria-label":"Открыть разделы",onClick:a[0]||(a[0]=i=>r.value=!0)},{default:y(()=>[...a[7]||(a[7]=[l("svg",{viewBox:"0 0 24 24",width:"22",height:"22",fill:"none",stroke:"currentColor","stroke-width":"2","aria-hidden":"true"},[l("path",{d:"M4 6h16M4 12h16M4 18h16"})],-1)])]),_:1}),l("form",{class:"studio-search",role:"search",onSubmit:a[3]||(a[3]=se(i=>o.$emit("search"),["prevent"]))},[a[9]||(a[9]=l("label",{class:"sr",for:"q"},"Поиск аниме",-1)),f(h(ye),{id:"q",modelValue:n.value,"onUpdate:modelValue":[a[1]||(a[1]=i=>n.value=i),a[2]||(a[2]=i=>o.$emit("input"))],autocomplete:"off",type:"search",placeholder:"Поиск аниме"},null,8,["modelValue"]),f(h(F),{type:"submit",severity:"secondary",text:"","aria-label":"Искать"},{default:y(()=>[...a[8]||(a[8]=[l("svg",{viewBox:"0 0 24 24",width:"18",height:"18",fill:"none",stroke:"currentColor","stroke-width":"2","aria-hidden":"true"},[l("circle",{cx:"11",cy:"11",r:"7"}),l("path",{d:"m20 20-4-4"})],-1)])]),_:1})],32)]),end:y(()=>[f(h(F),{as:"a",href:e.account?"#settings":"/auth/shikimori/login",severity:"secondary",text:"","aria-label":e.account?"Аккаунт":"Войти через Shikimori",class:"studio-account"},{default:y(()=>{var i;return[e.account?(s(),x(h(G),{key:0,image:e.account.avatar?h(oe)(e.account.avatar,h(ie).shikiOrigin):void 0,label:e.account.avatar?void 0:(((i=e.account.nickname)==null?void 0:i[0])||"Y").toUpperCase(),shape:"circle"},null,8,["image","label"])):(s(),d("span",tt,"Войти"))]}),_:1},8,["href","aria-label"])]),_:1}),f(h(J),{visible:r.value,"onUpdate:visible":a[5]||(a[5]=i=>r.value=i),class:"studio-drawer",header:"Yoru Студия"},{default:y(()=>[f(H,{"active-page":e.activePage,unread:e.unread,onNavigate:a[4]||(a[4]=i=>r.value=!1)},null,8,["active-page","unread"])]),_:1},8,["visible"])],64))}};export{ct as default};
