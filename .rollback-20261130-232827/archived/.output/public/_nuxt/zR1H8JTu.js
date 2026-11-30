import{Ct as e,Ft as t,Gt as n,Jt as r,Kt as i,Ot as a,St as o,Ut as s,Yt as c,_n as l,bn as u,ft as d,hn as f,ht as p,in as m,qt as h,rn as g,vt as _,wt as v,xt as y}from"#entry";import{a as b,i as x,r as S,t as C}from"./sKTBl0Zs.js";import{H as w,P as T,X as E,n as D}from"./u49g3Urd.js";import{t as O}from"./BvcMaKEX.js";import{t as k}from"./LE_lPSF6.js";import{r as A}from"./DhcOIivT.js";var j={name:`ChevronRightIcon`,extends:S};function M(e){return I(e)||F(e)||P(e)||N()}function N(){throw TypeError(`Invalid attempt to spread non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`)}function P(e,t){if(e){if(typeof e==`string`)return L(e,t);var n={}.toString.call(e).slice(8,-1);return n===`Object`&&e.constructor&&(n=e.constructor.name),n===`Map`||n===`Set`?Array.from(e):n===`Arguments`||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)?L(e,t):void 0}}function F(e){if(typeof Symbol<`u`&&e[Symbol.iterator]!=null||e[`@@iterator`]!=null)return Array.from(e)}function I(e){if(Array.isArray(e))return L(e)}function L(e,t){(t==null||t>e.length)&&(t=e.length);for(var n=0,r=Array(t);n<t;n++)r[n]=e[n];return r}j.render=function(e,n,r,i,a,o){return s(),v(`svg`,t({width:`14`,height:`14`,viewBox:`0 0 14 14`,fill:`none`,xmlns:`http://www.w3.org/2000/svg`},e.pti()),M(n[0]||=[y(`path`,{d:`M4.38708 13C4.28408 13.0005 4.18203 12.9804 4.08691 12.9409C3.99178 12.9014 3.9055 12.8433 3.83313 12.7701C3.68634 12.6231 3.60388 12.4238 3.60388 12.2161C3.60388 12.0084 3.68634 11.8091 3.83313 11.6622L8.50507 6.99022L3.83313 2.31827C3.69467 2.16968 3.61928 1.97313 3.62287 1.77005C3.62645 1.56698 3.70872 1.37322 3.85234 1.22959C3.99596 1.08597 4.18972 1.00371 4.3928 1.00012C4.59588 0.996539 4.79242 1.07192 4.94102 1.21039L10.1669 6.43628C10.3137 6.58325 10.3962 6.78249 10.3962 6.99022C10.3962 7.19795 10.3137 7.39718 10.1669 7.54416L4.94102 12.7701C4.86865 12.8433 4.78237 12.9014 4.68724 12.9409C4.59212 12.9804 4.49007 13.0005 4.38708 13Z`,fill:`currentColor`},null,-1)]),16)};var R={name:`ChevronUpIcon`,extends:S};function z(e){return U(e)||H(e)||V(e)||B()}function B(){throw TypeError(`Invalid attempt to spread non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`)}function V(e,t){if(e){if(typeof e==`string`)return W(e,t);var n={}.toString.call(e).slice(8,-1);return n===`Object`&&e.constructor&&(n=e.constructor.name),n===`Map`||n===`Set`?Array.from(e):n===`Arguments`||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)?W(e,t):void 0}}function H(e){if(typeof Symbol<`u`&&e[Symbol.iterator]!=null||e[`@@iterator`]!=null)return Array.from(e)}function U(e){if(Array.isArray(e))return W(e)}function W(e,t){(t==null||t>e.length)&&(t=e.length);for(var n=0,r=Array(t);n<t;n++)r[n]=e[n];return r}R.render=function(e,n,r,i,a,o){return s(),v(`svg`,t({width:`14`,height:`14`,viewBox:`0 0 14 14`,fill:`none`,xmlns:`http://www.w3.org/2000/svg`},e.pti()),z(n[0]||=[y(`path`,{d:`M12.2097 10.4113C12.1057 10.4118 12.0027 10.3915 11.9067 10.3516C11.8107 10.3118 11.7237 10.2532 11.6506 10.1792L6.93602 5.46461L2.22139 10.1476C2.07272 10.244 1.89599 10.2877 1.71953 10.2717C1.54307 10.2556 1.3771 10.1808 1.24822 10.0593C1.11933 9.93766 1.035 9.77633 1.00874 9.6011C0.982477 9.42587 1.0158 9.2469 1.10338 9.09287L6.37701 3.81923C6.52533 3.6711 6.72639 3.58789 6.93602 3.58789C7.14565 3.58789 7.3467 3.6711 7.49502 3.81923L12.7687 9.09287C12.9168 9.24119 13 9.44225 13 9.65187C13 9.8615 12.9168 10.0626 12.7687 10.2109C12.616 10.3487 12.4151 10.4207 12.2097 10.4113Z`,fill:`currentColor`},null,-1)]),16)};var G=D.extend({name:`accordioncontent`,classes:{root:`p-accordioncontent`,contentWrapper:`p-accordioncontent-wrapper`,content:`p-accordioncontent-content`}}),K={name:`AccordionContent`,extends:{name:`BaseAccordionContent`,extends:x,props:{as:{type:[String,Object],default:`DIV`},asChild:{type:Boolean,default:!1}},style:G,provide:function(){return{$pcAccordionContent:this,$parentInstance:this}}},inheritAttrs:!1,inject:[`$pcAccordion`,`$pcAccordionPanel`],computed:{id:function(){return`${this.$pcAccordion.$id}_accordioncontent_${this.$pcAccordionPanel.value}`},ariaLabelledby:function(){return`${this.$pcAccordion.$id}_accordionheader_${this.$pcAccordionPanel.value}`},attrs:function(){return t(this.a11yAttrs,this.ptmi(`root`,this.ptParams))},a11yAttrs:function(){return{id:this.id,role:`region`,"aria-labelledby":this.ariaLabelledby,"data-pc-name":`accordioncontent`,"data-p-active":this.$pcAccordionPanel.active}},ptParams:function(){return{context:{active:this.$pcAccordionPanel.active}}}}};K.render=function(n,r,a,u,f,h){return n.asChild?i(n.$slots,`default`,{key:1,class:l(n.cx(`root`)),active:h.$pcAccordionPanel.active,a11yAttrs:h.a11yAttrs}):(s(),o(d,t({key:0,name:`p-collapsible`},n.ptm(`transition`,h.ptParams)),{default:g(function(){return[!h.$pcAccordion.lazy||h.$pcAccordionPanel.active?m((s(),o(c(n.as),t({key:0,class:n.cx(`root`)},h.attrs),{default:g(function(){return[y(`div`,t({class:n.cx(`contentWrapper`)},n.ptm(`contentWrapper`,h.ptParams)),[y(`div`,t({class:n.cx(`content`)},n.ptm(`content`,h.ptParams)),[i(n.$slots,`default`)],16)],16)]}),_:3},16,[`class`])),[[p,h.$pcAccordion.lazy?!0:h.$pcAccordionPanel.active]]):e(``,!0)]}),_:3},16))};var q=D.extend({name:`accordionheader`,classes:{root:`p-accordionheader`,toggleicon:`p-accordionheader-toggle-icon`}}),J={name:`AccordionHeader`,extends:{name:`BaseAccordionHeader`,extends:x,props:{as:{type:[String,Object],default:`BUTTON`},asChild:{type:Boolean,default:!1}},style:q,provide:function(){return{$pcAccordionHeader:this,$parentInstance:this}}},inheritAttrs:!1,inject:[`$pcAccordion`,`$pcAccordionPanel`],methods:{onFocus:function(){this.$pcAccordion.selectOnFocus&&this.changeActiveValue()},onClick:function(){!this.$pcAccordion.selectOnFocus&&this.changeActiveValue()},onKeydown:function(e){switch(e.code){case`ArrowDown`:this.onArrowDownKey(e);break;case`ArrowUp`:this.onArrowUpKey(e);break;case`Home`:this.onHomeKey(e);break;case`End`:this.onEndKey(e);break;case`Enter`:case`NumpadEnter`:case`Space`:this.onEnterKey(e)}},onArrowDownKey:function(e){var t=this.findNextPanel(this.findPanel(e.currentTarget));t?this.changeFocusedPanel(e,t):this.onHomeKey(e),e.preventDefault()},onArrowUpKey:function(e){var t=this.findPrevPanel(this.findPanel(e.currentTarget));t?this.changeFocusedPanel(e,t):this.onEndKey(e),e.preventDefault()},onHomeKey:function(e){var t=this.findFirstPanel();this.changeFocusedPanel(e,t),e.preventDefault()},onEndKey:function(e){var t=this.findLastPanel();this.changeFocusedPanel(e,t),e.preventDefault()},onEnterKey:function(e){this.changeActiveValue(),e.preventDefault()},findPanel:function(e){return e?.closest(`[data-pc-name="accordionpanel"]`)},findHeader:function(e){return E(e,`[data-pc-name="accordionheader"]`)},findNextPanel:function(e){var t=arguments.length>1&&arguments[1]!==void 0&&arguments[1]?e:e.nextElementSibling;return t?T(t,`data-p-disabled`)?this.findNextPanel(t):this.findHeader(t):null},findPrevPanel:function(e){var t=arguments.length>1&&arguments[1]!==void 0&&arguments[1]?e:e.previousElementSibling;return t?T(t,`data-p-disabled`)?this.findPrevPanel(t):this.findHeader(t):null},findFirstPanel:function(){return this.findNextPanel(this.$pcAccordion.$el.firstElementChild,!0)},findLastPanel:function(){return this.findPrevPanel(this.$pcAccordion.$el.lastElementChild,!0)},changeActiveValue:function(){this.$pcAccordion.updateValue(this.$pcAccordionPanel.value)},changeFocusedPanel:function(e,t){w(this.findHeader(t))}},computed:{id:function(){return`${this.$pcAccordion.$id}_accordionheader_${this.$pcAccordionPanel.value}`},ariaControls:function(){return`${this.$pcAccordion.$id}_accordioncontent_${this.$pcAccordionPanel.value}`},attrs:function(){return t(this.asAttrs,this.a11yAttrs,this.ptmi(`root`,this.ptParams))},asAttrs:function(){return this.as===`BUTTON`?{type:`button`,disabled:this.$pcAccordionPanel.disabled}:void 0},a11yAttrs:function(){return{id:this.id,tabindex:this.$pcAccordion.tabindex,"aria-expanded":this.$pcAccordionPanel.active,"aria-controls":this.ariaControls,"data-pc-name":`accordionheader`,"data-p-disabled":this.$pcAccordionPanel.disabled,"data-p-active":this.$pcAccordionPanel.active,onFocus:this.onFocus,onKeydown:this.onKeydown}},ptParams:function(){return{context:{active:this.$pcAccordionPanel.active}}},dataP:function(){return b({active:this.$pcAccordionPanel.active})}},components:{ChevronUpIcon:R,ChevronDownIcon:O},directives:{ripple:C}};J.render=function(e,n,a,u,d,f){var p=r(`ripple`);return e.asChild?i(e.$slots,`default`,{key:1,class:l(e.cx(`root`)),active:f.$pcAccordionPanel.active,a11yAttrs:f.a11yAttrs,onClick:f.onClick}):m((s(),o(c(e.as),t({key:0,"data-p":f.dataP,class:e.cx(`root`),onClick:f.onClick},f.attrs),{default:g(function(){return[i(e.$slots,`default`,{active:f.$pcAccordionPanel.active}),i(e.$slots,`toggleicon`,{active:f.$pcAccordionPanel.active,class:l(e.cx(`toggleicon`))},function(){return[f.$pcAccordionPanel.active?(s(),o(c(f.$pcAccordion.$slots.collapseicon?f.$pcAccordion.$slots.collapseicon:f.$pcAccordion.collapseIcon?`span`:`ChevronUpIcon`),t({key:0,class:[f.$pcAccordion.collapseIcon,e.cx(`toggleicon`)],"aria-hidden":`true`},e.ptm(`toggleicon`,f.ptParams)),null,16,[`class`])):(s(),o(c(f.$pcAccordion.$slots.expandicon?f.$pcAccordion.$slots.expandicon:f.$pcAccordion.expandIcon?`span`:`ChevronDownIcon`),t({key:1,class:[f.$pcAccordion.expandIcon,e.cx(`toggleicon`)],"aria-hidden":`true`},e.ptm(`toggleicon`,f.ptParams)),null,16,[`class`]))]})]}),_:3},16,[`data-p`,`class`,`onClick`])),[[p]])};var Y=D.extend({name:`accordionpanel`,classes:{root:function(e){var t=e.instance,n=e.props;return[`p-accordionpanel`,{"p-accordionpanel-active":t.active,"p-disabled":n.disabled}]}}}),X={name:`AccordionPanel`,extends:{name:`BaseAccordionPanel`,extends:x,props:{value:{type:[String,Number],default:void 0},disabled:{type:Boolean,default:!1},as:{type:[String,Object],default:`DIV`},asChild:{type:Boolean,default:!1}},style:Y,provide:function(){return{$pcAccordionPanel:this,$parentInstance:this}}},inheritAttrs:!1,inject:[`$pcAccordion`],computed:{active:function(){return this.$pcAccordion.isItemActive(this.value)},attrs:function(){return t(this.a11yAttrs,this.ptmi(`root`,this.ptParams))},a11yAttrs:function(){return{"data-pc-name":`accordionpanel`,"data-p-disabled":this.disabled,"data-p-active":this.active}},ptParams:function(){return{context:{active:this.active}}}}};X.render=function(e,n,r,a,u,d){return e.asChild?i(e.$slots,`default`,{key:1,class:l(e.cx(`root`)),active:d.active,a11yAttrs:d.a11yAttrs}):(s(),o(c(e.as),t({key:0,class:e.cx(`root`)},d.attrs),{default:g(function(){return[i(e.$slots,`default`)]}),_:3},16,[`class`]))};var Z=D.extend({name:`accordion`,style:`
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
`,classes:{root:`p-accordion p-component`}}),Q={name:`Accordion`,extends:{name:`BaseAccordion`,extends:x,props:{value:{type:[String,Number,Array],default:void 0},multiple:{type:Boolean,default:!1},lazy:{type:Boolean,default:!1},tabindex:{type:Number,default:0},selectOnFocus:{type:Boolean,default:!1},expandIcon:{type:String,default:void 0},collapseIcon:{type:String,default:void 0},activeIndex:{type:[Number,Array],default:null}},style:Z,provide:function(){return{$pcAccordion:this,$parentInstance:this}}},inheritAttrs:!1,emits:[`update:value`,`update:activeIndex`,`tab-open`,`tab-close`,`tab-click`],data:function(){return{d_value:this.value}},watch:{value:function(e){this.d_value=e},activeIndex:{immediate:!0,handler:function(e){this.hasAccordionTab&&(this.d_value=this.multiple?e?.map(String):e?.toString())}}},methods:{isItemActive:function(e){return this.multiple?this.d_value?.includes(e):this.d_value===e},updateValue:function(e){var t=this.isItemActive(e);this.multiple?t?this.d_value=this.d_value.filter(function(t){return t!==e}):this.d_value?this.d_value.push(e):this.d_value=[e]:this.d_value=t?null:e,this.$emit(`update:value`,this.d_value),this.$emit(`update:activeIndex`,this.multiple?this.d_value?.map(Number):Number(this.d_value)),this.$emit(t?`tab-close`:`tab-open`,{originalEvent:void 0,index:Number(e)})},isAccordionTab:function(e){return e.type.name===`AccordionTab`},getTabProp:function(e,t){return e.props?e.props[t]:void 0},getKey:function(e,t){return this.getTabProp(e,`header`)||t},getHeaderPT:function(e,n){var r=this;return{root:t({onClick:function(e){return r.onTabClick(e,n)}},this.getTabProp(e,`headerProps`),this.getTabPT(e,`header`,n)),toggleicon:t(this.getTabProp(e,`headeractionprops`),this.getTabPT(e,`headeraction`,n))}},getContentPT:function(e,n){return{root:t(this.getTabProp(e,`contentProps`),this.getTabPT(e,`toggleablecontent`,n)),transition:this.getTabPT(e,`transition`,n),content:this.getTabPT(e,`content`,n)}},getTabPT:function(e,n,r){var i=this.tabs.length,a={props:e.props||{},parent:{instance:this,props:this.$props,state:this.$data},context:{index:r,count:i,first:r===0,last:r===i-1,active:this.isItemActive(`${r}`)}};return t(this.ptm(`accordiontab.${n}`,a),this.ptmo(this.getTabProp(e,`pt`),n,a))},onTabClick:function(e,t){this.$emit(`tab-click`,{originalEvent:e,index:t})}},computed:{tabs:function(){var e=this;return this.$slots.default().reduce(function(t,n){return e.isAccordionTab(n)?t.push(n):n.children&&n.children instanceof Array&&n.children.forEach(function(n){e.isAccordionTab(n)&&t.push(n)}),t},[])},hasAccordionTab:function(){return this.tabs.length}},components:{AccordionPanel:X,AccordionHeader:J,AccordionContent:K,ChevronUpIcon:R,ChevronRightIcon:j}};Q.render=function(r,d,f,p,m,y){var b=h(`AccordionHeader`),x=h(`AccordionContent`),S=h(`AccordionPanel`);return s(),v(`div`,t({class:r.cx(`root`)},r.ptmi(`root`)),[y.hasAccordionTab?(s(!0),v(_,{key:0},n(y.tabs,function(n,i){return s(),o(S,{key:y.getKey(n,i),value:`${i}`,pt:{root:y.getTabPT(n,`root`,i)},disabled:y.getTabProp(n,`disabled`)},{default:g(function(){return[a(b,{class:l(y.getTabProp(n,`headerClass`)),pt:y.getHeaderPT(n,i)},{toggleicon:g(function(e){return[e.active?(s(),o(c(r.$slots.collapseicon?r.$slots.collapseicon:r.collapseIcon?`span`:`ChevronDownIcon`),t({key:0,class:[r.collapseIcon,e.class],"aria-hidden":`true`},{ref_for:!0},y.getTabPT(n,`headericon`,i)),null,16,[`class`])):(s(),o(c(r.$slots.expandicon?r.$slots.expandicon:r.expandIcon?`span`:`ChevronUpIcon`),t({key:1,class:[r.expandIcon,e.class],"aria-hidden":`true`},{ref_for:!0},y.getTabPT(n,`headericon`,i)),null,16,[`class`]))]}),default:g(function(){return[n.children&&n.children.headericon?(s(),o(c(n.children.headericon),{key:0,isTabActive:y.isItemActive(`${i}`),active:y.isItemActive(`${i}`),index:i},null,8,[`isTabActive`,`active`,`index`])):e(``,!0),n.props&&n.props.header?(s(),v(`span`,t({key:1,ref_for:!0},y.getTabPT(n,`headertitle`,i)),u(n.props.header),17)):e(``,!0),n.children&&n.children.header?(s(),o(c(n.children.header),{key:2})):e(``,!0)]}),_:2},1032,[`class`,`pt`]),a(x,{pt:y.getContentPT(n,i)},{default:g(function(){return[(s(),o(c(n)))]}),_:2},1032,[`pt`])]}),_:2},1032,[`value`,`pt`,`disabled`])}),128)):i(r.$slots,`default`,{key:1})],16)};var $={class:`studio-schedule-items`},ee={__name:`StudioSchedule`,props:{days:Array,dayName:Function,episodeLabel:Function},setup(e){return(t,r)=>(s(),o(f(Q),{key:e.days[0]?.[0],value:[String(e.days[0]?.[0])],multiple:``,class:`studio-schedule`},{default:g(()=>[(s(!0),v(_,null,n(e.days,([t,r])=>(s(),o(f(X),{key:t,value:String(t)},{default:g(()=>[a(f(J),null,{default:g(()=>[y(`span`,null,u(e.dayName(t)),1),a(f(k),{value:r.length,severity:`secondary`},null,8,[`value`])]),_:2},1024),a(f(K),null,{default:g(()=>[y(`div`,$,[(s(!0),v(_,null,n(r,t=>(s(),o(A,{key:t.anime.id,anime:t.anime,meta:e.episodeLabel(t)},null,8,[`anime`,`meta`]))),128))])]),_:2},1024)]),_:2},1032,[`value`]))),128))]),_:1},8,[`value`]))}};export{ee as default};