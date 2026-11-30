import{a as F,s as $,R as O,f as z}from"./index-CqhzWsDF.js";import{c as o,d as f,f as m,ar as c,E as s,a6 as l,b as N,an as p,a7 as h,ah as M,B as P,af as W,D as A,at as R,as as k,F as w,r as I,G as b,t as L,u as y}from"./hscroll-C9KphtI9.js";import{B as C,b as V,Q as D,z as Z}from"./index-C7y7zSWg.js";import{s as G}from"./index-Cs5NPARl.js";import{s as Q}from"./index-DUqMr4Aj.js";import{_ as q}from"./main-Cq2Ko3bL.js";var E={name:"ChevronRightIcon",extends:F};function J(e){return ne(e)||ee(e)||Y(e)||X()}function X(){throw new TypeError(`Invalid attempt to spread non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`)}function Y(e,n){if(e){if(typeof e=="string")return S(e,n);var t={}.toString.call(e).slice(8,-1);return t==="Object"&&e.constructor&&(t=e.constructor.name),t==="Map"||t==="Set"?Array.from(e):t==="Arguments"||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t)?S(e,n):void 0}}function ee(e){if(typeof Symbol<"u"&&e[Symbol.iterator]!=null||e["@@iterator"]!=null)return Array.from(e)}function ne(e){if(Array.isArray(e))return S(e)}function S(e,n){(n==null||n>e.length)&&(n=e.length);for(var t=0,a=Array(n);t<n;t++)a[t]=e[t];return a}function te(e,n,t,a,d,r){return o(),f("svg",c({width:"14",height:"14",viewBox:"0 0 14 14",fill:"none",xmlns:"http://www.w3.org/2000/svg"},e.pti()),J(n[0]||(n[0]=[m("path",{d:"M4.38708 13C4.28408 13.0005 4.18203 12.9804 4.08691 12.9409C3.99178 12.9014 3.9055 12.8433 3.83313 12.7701C3.68634 12.6231 3.60388 12.4238 3.60388 12.2161C3.60388 12.0084 3.68634 11.8091 3.83313 11.6622L8.50507 6.99022L3.83313 2.31827C3.69467 2.16968 3.61928 1.97313 3.62287 1.77005C3.62645 1.56698 3.70872 1.37322 3.85234 1.22959C3.99596 1.08597 4.18972 1.00371 4.3928 1.00012C4.59588 0.996539 4.79242 1.07192 4.94102 1.21039L10.1669 6.43628C10.3137 6.58325 10.3962 6.78249 10.3962 6.99022C10.3962 7.19795 10.3137 7.39718 10.1669 7.54416L4.94102 12.7701C4.86865 12.8433 4.78237 12.9014 4.68724 12.9409C4.59212 12.9804 4.49007 13.0005 4.38708 13Z",fill:"currentColor"},null,-1)])),16)}E.render=te;var x={name:"ChevronUpIcon",extends:F};function re(e){return ie(e)||ce(e)||oe(e)||ae()}function ae(){throw new TypeError(`Invalid attempt to spread non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`)}function oe(e,n){if(e){if(typeof e=="string")return _(e,n);var t={}.toString.call(e).slice(8,-1);return t==="Object"&&e.constructor&&(t=e.constructor.name),t==="Map"||t==="Set"?Array.from(e):t==="Arguments"||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t)?_(e,n):void 0}}function ce(e){if(typeof Symbol<"u"&&e[Symbol.iterator]!=null||e["@@iterator"]!=null)return Array.from(e)}function ie(e){if(Array.isArray(e))return _(e)}function _(e,n){(n==null||n>e.length)&&(n=e.length);for(var t=0,a=Array(n);t<n;t++)a[t]=e[t];return a}function de(e,n,t,a,d,r){return o(),f("svg",c({width:"14",height:"14",viewBox:"0 0 14 14",fill:"none",xmlns:"http://www.w3.org/2000/svg"},e.pti()),re(n[0]||(n[0]=[m("path",{d:"M12.2097 10.4113C12.1057 10.4118 12.0027 10.3915 11.9067 10.3516C11.8107 10.3118 11.7237 10.2532 11.6506 10.1792L6.93602 5.46461L2.22139 10.1476C2.07272 10.244 1.89599 10.2877 1.71953 10.2717C1.54307 10.2556 1.3771 10.1808 1.24822 10.0593C1.11933 9.93766 1.035 9.77633 1.00874 9.6011C0.982477 9.42587 1.0158 9.2469 1.10338 9.09287L6.37701 3.81923C6.52533 3.6711 6.72639 3.58789 6.93602 3.58789C7.14565 3.58789 7.3467 3.6711 7.49502 3.81923L12.7687 9.09287C12.9168 9.24119 13 9.44225 13 9.65187C13 9.8615 12.9168 10.0626 12.7687 10.2109C12.616 10.3487 12.4151 10.4207 12.2097 10.4113Z",fill:"currentColor"},null,-1)])),16)}x.render=de;var se={root:"p-accordioncontent",contentWrapper:"p-accordioncontent-wrapper",content:"p-accordioncontent-content"},le=C.extend({name:"accordioncontent",classes:se}),ue={name:"BaseAccordionContent",extends:$,props:{as:{type:[String,Object],default:"DIV"},asChild:{type:Boolean,default:!1}},style:le,provide:function(){return{$pcAccordionContent:this,$parentInstance:this}}},K={name:"AccordionContent",extends:ue,inheritAttrs:!1,inject:["$pcAccordion","$pcAccordionPanel"],computed:{id:function(){return"".concat(this.$pcAccordion.$id,"_accordioncontent_").concat(this.$pcAccordionPanel.value)},ariaLabelledby:function(){return"".concat(this.$pcAccordion.$id,"_accordionheader_").concat(this.$pcAccordionPanel.value)},attrs:function(){return c(this.a11yAttrs,this.ptmi("root",this.ptParams))},a11yAttrs:function(){return{id:this.id,role:"region","aria-labelledby":this.ariaLabelledby,"data-pc-name":"accordioncontent","data-p-active":this.$pcAccordionPanel.active}},ptParams:function(){return{context:{active:this.$pcAccordionPanel.active}}}}};function pe(e,n,t,a,d,r){return e.asChild?h(e.$slots,"default",{key:1,class:A(e.cx("root")),active:r.$pcAccordionPanel.active,a11yAttrs:r.a11yAttrs}):(o(),s(W,c({key:0,name:"p-collapsible"},e.ptm("transition",r.ptParams)),{default:l(function(){return[!r.$pcAccordion.lazy||r.$pcAccordionPanel.active?N((o(),s(p(e.as),c({key:0,class:e.cx("root")},r.attrs),{default:l(function(){return[m("div",c({class:e.cx("contentWrapper")},e.ptm("contentWrapper",r.ptParams)),[m("div",c({class:e.cx("content")},e.ptm("content",r.ptParams)),[h(e.$slots,"default")],16)],16)]}),_:3},16,["class"])),[[M,r.$pcAccordion.lazy?!0:r.$pcAccordionPanel.active]]):P("",!0)]}),_:3},16))}K.render=pe;var he={root:"p-accordionheader",toggleicon:"p-accordionheader-toggle-icon"},fe=C.extend({name:"accordionheader",classes:he}),ve={name:"BaseAccordionHeader",extends:$,props:{as:{type:[String,Object],default:"BUTTON"},asChild:{type:Boolean,default:!1}},style:fe,provide:function(){return{$pcAccordionHeader:this,$parentInstance:this}}},B={name:"AccordionHeader",extends:ve,inheritAttrs:!1,inject:["$pcAccordion","$pcAccordionPanel"],methods:{onFocus:function(){this.$pcAccordion.selectOnFocus&&this.changeActiveValue()},onClick:function(){!this.$pcAccordion.selectOnFocus&&this.changeActiveValue()},onKeydown:function(n){switch(n.code){case"ArrowDown":this.onArrowDownKey(n);break;case"ArrowUp":this.onArrowUpKey(n);break;case"Home":this.onHomeKey(n);break;case"End":this.onEndKey(n);break;case"Enter":case"NumpadEnter":case"Space":this.onEnterKey(n);break}},onArrowDownKey:function(n){var t=this.findNextPanel(this.findPanel(n.currentTarget));t?this.changeFocusedPanel(n,t):this.onHomeKey(n),n.preventDefault()},onArrowUpKey:function(n){var t=this.findPrevPanel(this.findPanel(n.currentTarget));t?this.changeFocusedPanel(n,t):this.onEndKey(n),n.preventDefault()},onHomeKey:function(n){var t=this.findFirstPanel();this.changeFocusedPanel(n,t),n.preventDefault()},onEndKey:function(n){var t=this.findLastPanel();this.changeFocusedPanel(n,t),n.preventDefault()},onEnterKey:function(n){this.changeActiveValue(),n.preventDefault()},findPanel:function(n){return n==null?void 0:n.closest('[data-pc-name="accordionpanel"]')},findHeader:function(n){return Z(n,'[data-pc-name="accordionheader"]')},findNextPanel:function(n){var t=arguments.length>1&&arguments[1]!==void 0?arguments[1]:!1,a=t?n:n.nextElementSibling;return a?D(a,"data-p-disabled")?this.findNextPanel(a):this.findHeader(a):null},findPrevPanel:function(n){var t=arguments.length>1&&arguments[1]!==void 0?arguments[1]:!1,a=t?n:n.previousElementSibling;return a?D(a,"data-p-disabled")?this.findPrevPanel(a):this.findHeader(a):null},findFirstPanel:function(){return this.findNextPanel(this.$pcAccordion.$el.firstElementChild,!0)},findLastPanel:function(){return this.findPrevPanel(this.$pcAccordion.$el.lastElementChild,!0)},changeActiveValue:function(){this.$pcAccordion.updateValue(this.$pcAccordionPanel.value)},changeFocusedPanel:function(n,t){V(this.findHeader(t))}},computed:{id:function(){return"".concat(this.$pcAccordion.$id,"_accordionheader_").concat(this.$pcAccordionPanel.value)},ariaControls:function(){return"".concat(this.$pcAccordion.$id,"_accordioncontent_").concat(this.$pcAccordionPanel.value)},attrs:function(){return c(this.asAttrs,this.a11yAttrs,this.ptmi("root",this.ptParams))},asAttrs:function(){return this.as==="BUTTON"?{type:"button",disabled:this.$pcAccordionPanel.disabled}:void 0},a11yAttrs:function(){return{id:this.id,tabindex:this.$pcAccordion.tabindex,"aria-expanded":this.$pcAccordionPanel.active,"aria-controls":this.ariaControls,"data-pc-name":"accordionheader","data-p-disabled":this.$pcAccordionPanel.disabled,"data-p-active":this.$pcAccordionPanel.active,onFocus:this.onFocus,onKeydown:this.onKeydown}},ptParams:function(){return{context:{active:this.$pcAccordionPanel.active}}},dataP:function(){return z({active:this.$pcAccordionPanel.active})}},components:{ChevronUpIcon:x,ChevronDownIcon:G},directives:{ripple:O}};function me(e,n,t,a,d,r){var v=R("ripple");return e.asChild?h(e.$slots,"default",{key:1,class:A(e.cx("root")),active:r.$pcAccordionPanel.active,a11yAttrs:r.a11yAttrs,onClick:r.onClick}):N((o(),s(p(e.as),c({key:0,"data-p":r.dataP,class:e.cx("root"),onClick:r.onClick},r.attrs),{default:l(function(){return[h(e.$slots,"default",{active:r.$pcAccordionPanel.active}),h(e.$slots,"toggleicon",{active:r.$pcAccordionPanel.active,class:A(e.cx("toggleicon"))},function(){return[r.$pcAccordionPanel.active?(o(),s(p(r.$pcAccordion.$slots.collapseicon?r.$pcAccordion.$slots.collapseicon:r.$pcAccordion.collapseIcon?"span":"ChevronUpIcon"),c({key:0,class:[r.$pcAccordion.collapseIcon,e.cx("toggleicon")],"aria-hidden":"true"},e.ptm("toggleicon",r.ptParams)),null,16,["class"])):(o(),s(p(r.$pcAccordion.$slots.expandicon?r.$pcAccordion.$slots.expandicon:r.$pcAccordion.expandIcon?"span":"ChevronDownIcon"),c({key:1,class:[r.$pcAccordion.expandIcon,e.cx("toggleicon")],"aria-hidden":"true"},e.ptm("toggleicon",r.ptParams)),null,16,["class"]))]})]}),_:3},16,["data-p","class","onClick"])),[[v]])}B.render=me;var ge={root:function(n){var t=n.instance,a=n.props;return["p-accordionpanel",{"p-accordionpanel-active":t.active,"p-disabled":a.disabled}]}},ye=C.extend({name:"accordionpanel",classes:ge}),be={name:"BaseAccordionPanel",extends:$,props:{value:{type:[String,Number],default:void 0},disabled:{type:Boolean,default:!1},as:{type:[String,Object],default:"DIV"},asChild:{type:Boolean,default:!1}},style:ye,provide:function(){return{$pcAccordionPanel:this,$parentInstance:this}}},H={name:"AccordionPanel",extends:be,inheritAttrs:!1,inject:["$pcAccordion"],computed:{active:function(){return this.$pcAccordion.isItemActive(this.value)},attrs:function(){return c(this.a11yAttrs,this.ptmi("root",this.ptParams))},a11yAttrs:function(){return{"data-pc-name":"accordionpanel","data-p-disabled":this.disabled,"data-p-active":this.active}},ptParams:function(){return{context:{active:this.active}}}}};function Ae(e,n,t,a,d,r){return e.asChild?h(e.$slots,"default",{key:1,class:A(e.cx("root")),active:r.active,a11yAttrs:r.a11yAttrs}):(o(),s(p(e.as),c({key:0,class:e.cx("root")},r.attrs),{default:l(function(){return[h(e.$slots,"default")]}),_:3},16,["class"]))}H.render=Ae;var Pe=`
    .p-accordionpanel {
        display: flex;
        flex-direction: column;
        border-style: solid;
        border-width: dt('accordion.panel.border.width');
        border-color: dt('accordion.panel.border.color');
    }

    .p-accordionheader {
        all: unset;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: dt('accordion.header.padding');
        color: dt('accordion.header.color');
        background: dt('accordion.header.background');
        border-style: solid;
        border-width: dt('accordion.header.border.width');
        border-color: dt('accordion.header.border.color');
        font-weight: dt('accordion.header.font.weight');
        border-radius: dt('accordion.header.border.radius');
        transition:
            background dt('accordion.transition.duration'),
            color dt('accordion.transition.duration'),
            outline-color dt('accordion.transition.duration'),
            box-shadow dt('accordion.transition.duration');
        outline-color: transparent;
    }

    .p-accordionpanel:first-child > .p-accordionheader {
        border-width: dt('accordion.header.first.border.width');
        border-start-start-radius: dt('accordion.header.first.top.border.radius');
        border-start-end-radius: dt('accordion.header.first.top.border.radius');
    }

    .p-accordionpanel:last-child > .p-accordionheader {
        border-end-start-radius: dt('accordion.header.last.bottom.border.radius');
        border-end-end-radius: dt('accordion.header.last.bottom.border.radius');
    }

    .p-accordionpanel:last-child.p-accordionpanel-active > .p-accordionheader {
        border-end-start-radius: dt('accordion.header.last.active.bottom.border.radius');
        border-end-end-radius: dt('accordion.header.last.active.bottom.border.radius');
    }

    .p-accordionheader-toggle-icon {
        color: dt('accordion.header.toggle.icon.color');
    }

    .p-accordionpanel:not(.p-disabled) .p-accordionheader:focus-visible {
        box-shadow: dt('accordion.header.focus.ring.shadow');
        outline: dt('accordion.header.focus.ring.width') dt('accordion.header.focus.ring.style') dt('accordion.header.focus.ring.color');
        outline-offset: dt('accordion.header.focus.ring.offset');
    }

    .p-accordionpanel:not(.p-accordionpanel-active):not(.p-disabled) > .p-accordionheader:hover {
        background: dt('accordion.header.hover.background');
        color: dt('accordion.header.hover.color');
    }

    .p-accordionpanel:not(.p-accordionpanel-active):not(.p-disabled) .p-accordionheader:hover .p-accordionheader-toggle-icon {
        color: dt('accordion.header.toggle.icon.hover.color');
    }

    .p-accordionpanel:not(.p-disabled).p-accordionpanel-active > .p-accordionheader {
        background: dt('accordion.header.active.background');
        color: dt('accordion.header.active.color');
    }

    .p-accordionpanel:not(.p-disabled).p-accordionpanel-active > .p-accordionheader .p-accordionheader-toggle-icon {
        color: dt('accordion.header.toggle.icon.active.color');
    }

    .p-accordionpanel:not(.p-disabled).p-accordionpanel-active > .p-accordionheader:hover {
        background: dt('accordion.header.active.hover.background');
        color: dt('accordion.header.active.hover.color');
    }

    .p-accordionpanel:not(.p-disabled).p-accordionpanel-active > .p-accordionheader:hover .p-accordionheader-toggle-icon {
        color: dt('accordion.header.toggle.icon.active.hover.color');
    }

    .p-accordioncontent {
        display: grid;
        grid-template-rows: 1fr;
    }

    .p-accordioncontent-wrapper {
        min-height: 0;
    }

    .p-accordioncontent-content {
        border-style: solid;
        border-width: dt('accordion.content.border.width');
        border-color: dt('accordion.content.border.color');
        background-color: dt('accordion.content.background');
        color: dt('accordion.content.color');
        padding: dt('accordion.content.padding');
    }
`,$e={root:"p-accordion p-component"},Ce=C.extend({name:"accordion",style:Pe,classes:$e}),Te={name:"BaseAccordion",extends:$,props:{value:{type:[String,Number,Array],default:void 0},multiple:{type:Boolean,default:!1},lazy:{type:Boolean,default:!1},tabindex:{type:Number,default:0},selectOnFocus:{type:Boolean,default:!1},expandIcon:{type:String,default:void 0},collapseIcon:{type:String,default:void 0},activeIndex:{type:[Number,Array],default:null}},style:Ce,provide:function(){return{$pcAccordion:this,$parentInstance:this}}},U={name:"Accordion",extends:Te,inheritAttrs:!1,emits:["update:value","update:activeIndex","tab-open","tab-close","tab-click"],data:function(){return{d_value:this.value}},watch:{value:function(n){this.d_value=n},activeIndex:{immediate:!0,handler:function(n){this.hasAccordionTab&&(this.d_value=this.multiple?n==null?void 0:n.map(String):n==null?void 0:n.toString())}}},methods:{isItemActive:function(n){var t;return this.multiple?(t=this.d_value)===null||t===void 0?void 0:t.includes(n):this.d_value===n},updateValue:function(n){var t,a=this.isItemActive(n);this.multiple?a?this.d_value=this.d_value.filter(function(d){return d!==n}):this.d_value?this.d_value.push(n):this.d_value=[n]:this.d_value=a?null:n,this.$emit("update:value",this.d_value),this.$emit("update:activeIndex",this.multiple?(t=this.d_value)===null||t===void 0?void 0:t.map(Number):Number(this.d_value)),this.$emit(a?"tab-close":"tab-open",{originalEvent:void 0,index:Number(n)})},isAccordionTab:function(n){return n.type.name==="AccordionTab"},getTabProp:function(n,t){return n.props?n.props[t]:void 0},getKey:function(n,t){return this.getTabProp(n,"header")||t},getHeaderPT:function(n,t){var a=this;return{root:c({onClick:function(r){return a.onTabClick(r,t)}},this.getTabProp(n,"headerProps"),this.getTabPT(n,"header",t)),toggleicon:c(this.getTabProp(n,"headeractionprops"),this.getTabPT(n,"headeraction",t))}},getContentPT:function(n,t){return{root:c(this.getTabProp(n,"contentProps"),this.getTabPT(n,"toggleablecontent",t)),transition:this.getTabPT(n,"transition",t),content:this.getTabPT(n,"content",t)}},getTabPT:function(n,t,a){var d=this.tabs.length,r={props:n.props||{},parent:{instance:this,props:this.$props,state:this.$data},context:{index:a,count:d,first:a===0,last:a===d-1,active:this.isItemActive("".concat(a))}};return c(this.ptm("accordiontab.".concat(t),r),this.ptmo(this.getTabProp(n,"pt"),t,r))},onTabClick:function(n,t){this.$emit("tab-click",{originalEvent:n,index:t})}},computed:{tabs:function(){var n=this;return this.$slots.default().reduce(function(t,a){return n.isAccordionTab(a)?t.push(a):a.children&&a.children instanceof Array&&a.children.forEach(function(d){n.isAccordionTab(d)&&t.push(d)}),t},[])},hasAccordionTab:function(){return this.tabs.length}},components:{AccordionPanel:H,AccordionHeader:B,AccordionContent:K,ChevronUpIcon:x,ChevronRightIcon:E}};function ke(e,n,t,a,d,r){var v=k("AccordionHeader"),g=k("AccordionContent"),j=k("AccordionPanel");return o(),f("div",c({class:e.cx("root")},e.ptmi("root")),[r.hasAccordionTab?(o(!0),f(w,{key:0},I(r.tabs,function(i,u){return o(),s(j,{key:r.getKey(i,u),value:"".concat(u),pt:{root:r.getTabPT(i,"root",u)},disabled:r.getTabProp(i,"disabled")},{default:l(function(){return[b(v,{class:A(r.getTabProp(i,"headerClass")),pt:r.getHeaderPT(i,u)},{toggleicon:l(function(T){return[T.active?(o(),s(p(e.$slots.collapseicon?e.$slots.collapseicon:e.collapseIcon?"span":"ChevronDownIcon"),c({key:0,class:[e.collapseIcon,T.class],"aria-hidden":"true"},{ref_for:!0},r.getTabPT(i,"headericon",u)),null,16,["class"])):(o(),s(p(e.$slots.expandicon?e.$slots.expandicon:e.expandIcon?"span":"ChevronUpIcon"),c({key:1,class:[e.expandIcon,T.class],"aria-hidden":"true"},{ref_for:!0},r.getTabPT(i,"headericon",u)),null,16,["class"]))]}),default:l(function(){return[i.children&&i.children.headericon?(o(),s(p(i.children.headericon),{key:0,isTabActive:r.isItemActive("".concat(u)),active:r.isItemActive("".concat(u)),index:u},null,8,["isTabActive","active","index"])):P("",!0),i.props&&i.props.header?(o(),f("span",c({key:1,ref_for:!0},r.getTabPT(i,"headertitle",u)),L(i.props.header),17)):P("",!0),i.children&&i.children.header?(o(),s(p(i.children.header),{key:2})):P("",!0)]}),_:2},1032,["class","pt"]),b(g,{pt:r.getContentPT(i,u)},{default:l(function(){return[(o(),s(p(i)))]}),_:2},1032,["pt"])]}),_:2},1032,["value","pt","disabled"])}),128)):h(e.$slots,"default",{key:1})],16)}U.render=ke;const we={class:"studio-schedule-items"},He={__name:"StudioSchedule",props:{days:Array,dayName:Function,episodeLabel:Function},setup(e){return(n,t)=>{var a,d;return o(),s(y(U),{key:(a=e.days[0])==null?void 0:a[0],value:[String((d=e.days[0])==null?void 0:d[0])],multiple:"",class:"studio-schedule"},{default:l(()=>[(o(!0),f(w,null,I(e.days,([r,v])=>(o(),s(y(H),{key:r,value:String(r)},{default:l(()=>[b(y(B),null,{default:l(()=>[m("span",null,L(e.dayName(r)),1),b(y(Q),{value:v.length,severity:"secondary"},null,8,["value"])]),_:2},1024),b(y(K),null,{default:l(()=>[m("div",we,[(o(!0),f(w,null,I(v,g=>(o(),s(q,{key:g.anime.id,anime:g.anime,meta:e.episodeLabel(g)},null,8,["anime","meta"]))),128))])]),_:2},1024)]),_:2},1032,["value"]))),128))]),_:1},8,["value"])}}};export{He as default};
