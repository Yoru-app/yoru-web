import{Dt as e,Ft as t,J as n,Ot as r,Pt as i,Rt as a,W as o,Z as s,_t as c,bt as l,dt as u,et as d,gt as f,nt as p,rt as m,st as h,tt as g,vt as _,xt as v,yt as y}from"./motion-nfOq14MK.js";import{a as b,i as x,r as S,t as C}from"./ripple-iZGfwEI6.js";import{H as w,P as T,X as E,n as D}from"./service-i9pcS2FN.js";import{t as O}from"./chevrondown-Bjxsb_Sh.js";import{t as k}from"./badge-CDiLdMcQ.js";import{r as A}from"./main-DXawXRRf.js";var j={name:`ChevronRightIcon`,extends:S};function M(e){return I(e)||F(e)||P(e)||N()}function N(){throw TypeError(`Invalid attempt to spread non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`)}function P(e,t){if(e){if(typeof e==`string`)return L(e,t);var n={}.toString.call(e).slice(8,-1);return n===`Object`&&e.constructor&&(n=e.constructor.name),n===`Map`||n===`Set`?Array.from(e):n===`Arguments`||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)?L(e,t):void 0}}function F(e){if(typeof Symbol<`u`&&e[Symbol.iterator]!=null||e[`@@iterator`]!=null)return Array.from(e)}function I(e){if(Array.isArray(e))return L(e)}function L(e,t){(t==null||t>e.length)&&(t=e.length);for(var n=0,r=Array(t);n<t;n++)r[n]=e[n];return r}j.render=function(e,t,n,r,i,a){return f(),m(`svg`,u({width:`14`,height:`14`,viewBox:`0 0 14 14`,fill:`none`,xmlns:`http://www.w3.org/2000/svg`},e.pti()),M(t[0]||=[d(`path`,{d:`M4.38708 13C4.28408 13.0005 4.18203 12.9804 4.08691 12.9409C3.99178 12.9014 3.9055 12.8433 3.83313 12.7701C3.68634 12.6231 3.60388 12.4238 3.60388 12.2161C3.60388 12.0084 3.68634 11.8091 3.83313 11.6622L8.50507 6.99022L3.83313 2.31827C3.69467 2.16968 3.61928 1.97313 3.62287 1.77005C3.62645 1.56698 3.70872 1.37322 3.85234 1.22959C3.99596 1.08597 4.18972 1.00371 4.3928 1.00012C4.59588 0.996539 4.79242 1.07192 4.94102 1.21039L10.1669 6.43628C10.3137 6.58325 10.3962 6.78249 10.3962 6.99022C10.3962 7.19795 10.3137 7.39718 10.1669 7.54416L4.94102 12.7701C4.86865 12.8433 4.78237 12.9014 4.68724 12.9409C4.59212 12.9804 4.49007 13.0005 4.38708 13Z`,fill:`currentColor`},null,-1)]),16)};var R={name:`ChevronUpIcon`,extends:S};function z(e){return U(e)||H(e)||V(e)||B()}function B(){throw TypeError(`Invalid attempt to spread non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`)}function V(e,t){if(e){if(typeof e==`string`)return W(e,t);var n={}.toString.call(e).slice(8,-1);return n===`Object`&&e.constructor&&(n=e.constructor.name),n===`Map`||n===`Set`?Array.from(e):n===`Arguments`||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)?W(e,t):void 0}}function H(e){if(typeof Symbol<`u`&&e[Symbol.iterator]!=null||e[`@@iterator`]!=null)return Array.from(e)}function U(e){if(Array.isArray(e))return W(e)}function W(e,t){(t==null||t>e.length)&&(t=e.length);for(var n=0,r=Array(t);n<t;n++)r[n]=e[n];return r}R.render=function(e,t,n,r,i,a){return f(),m(`svg`,u({width:`14`,height:`14`,viewBox:`0 0 14 14`,fill:`none`,xmlns:`http://www.w3.org/2000/svg`},e.pti()),z(t[0]||=[d(`path`,{d:`M12.2097 10.4113C12.1057 10.4118 12.0027 10.3915 11.9067 10.3516C11.8107 10.3118 11.7237 10.2532 11.6506 10.1792L6.93602 5.46461L2.22139 10.1476C2.07272 10.244 1.89599 10.2877 1.71953 10.2717C1.54307 10.2556 1.3771 10.1808 1.24822 10.0593C1.11933 9.93766 1.035 9.77633 1.00874 9.6011C0.982477 9.42587 1.0158 9.2469 1.10338 9.09287L6.37701 3.81923C6.52533 3.6711 6.72639 3.58789 6.93602 3.58789C7.14565 3.58789 7.3467 3.6711 7.49502 3.81923L12.7687 9.09287C12.9168 9.24119 13 9.44225 13 9.65187C13 9.8615 12.9168 10.0626 12.7687 10.2109C12.616 10.3487 12.4151 10.4207 12.2097 10.4113Z`,fill:`currentColor`},null,-1)]),16)};var G=D.extend({name:`accordioncontent`,classes:{root:`p-accordioncontent`,contentWrapper:`p-accordioncontent-wrapper`,content:`p-accordioncontent-content`}}),K={name:`AccordionContent`,extends:{name:`BaseAccordionContent`,extends:x,props:{as:{type:[String,Object],default:`DIV`},asChild:{type:Boolean,default:!1}},style:G,provide:function(){return{$pcAccordionContent:this,$parentInstance:this}}},inheritAttrs:!1,inject:[`$pcAccordion`,`$pcAccordionPanel`],computed:{id:function(){return`${this.$pcAccordion.$id}_accordioncontent_${this.$pcAccordionPanel.value}`},ariaLabelledby:function(){return`${this.$pcAccordion.$id}_accordionheader_${this.$pcAccordionPanel.value}`},attrs:function(){return u(this.a11yAttrs,this.ptmi(`root`,this.ptParams))},a11yAttrs:function(){return{id:this.id,role:`region`,"aria-labelledby":this.ariaLabelledby,"data-pc-name":`accordioncontent`,"data-p-active":this.$pcAccordionPanel.active}},ptParams:function(){return{context:{active:this.$pcAccordionPanel.active}}}}};K.render=function(i,a,s,c,l,m){return i.asChild?_(i.$slots,`default`,{key:1,class:t(i.cx(`root`)),active:m.$pcAccordionPanel.active,a11yAttrs:m.a11yAttrs}):(f(),g(o,u({key:0,name:`p-collapsible`},i.ptm(`transition`,m.ptParams)),{default:e(function(){return[!m.$pcAccordion.lazy||m.$pcAccordionPanel.active?r((f(),g(v(i.as),u({key:0,class:i.cx(`root`)},m.attrs),{default:e(function(){return[d(`div`,u({class:i.cx(`contentWrapper`)},i.ptm(`contentWrapper`,m.ptParams)),[d(`div`,u({class:i.cx(`content`)},i.ptm(`content`,m.ptParams)),[_(i.$slots,`default`)],16)],16)]}),_:3},16,[`class`])),[[n,m.$pcAccordion.lazy?!0:m.$pcAccordionPanel.active]]):p(``,!0)]}),_:3},16))};var q=D.extend({name:`accordionheader`,classes:{root:`p-accordionheader`,toggleicon:`p-accordionheader-toggle-icon`}}),J={name:`AccordionHeader`,extends:{name:`BaseAccordionHeader`,extends:x,props:{as:{type:[String,Object],default:`BUTTON`},asChild:{type:Boolean,default:!1}},style:q,provide:function(){return{$pcAccordionHeader:this,$parentInstance:this}}},inheritAttrs:!1,inject:[`$pcAccordion`,`$pcAccordionPanel`],methods:{onFocus:function(){this.$pcAccordion.selectOnFocus&&this.changeActiveValue()},onClick:function(){!this.$pcAccordion.selectOnFocus&&this.changeActiveValue()},onKeydown:function(e){switch(e.code){case`ArrowDown`:this.onArrowDownKey(e);break;case`ArrowUp`:this.onArrowUpKey(e);break;case`Home`:this.onHomeKey(e);break;case`End`:this.onEndKey(e);break;case`Enter`:case`NumpadEnter`:case`Space`:this.onEnterKey(e)}},onArrowDownKey:function(e){var t=this.findNextPanel(this.findPanel(e.currentTarget));t?this.changeFocusedPanel(e,t):this.onHomeKey(e),e.preventDefault()},onArrowUpKey:function(e){var t=this.findPrevPanel(this.findPanel(e.currentTarget));t?this.changeFocusedPanel(e,t):this.onEndKey(e),e.preventDefault()},onHomeKey:function(e){var t=this.findFirstPanel();this.changeFocusedPanel(e,t),e.preventDefault()},onEndKey:function(e){var t=this.findLastPanel();this.changeFocusedPanel(e,t),e.preventDefault()},onEnterKey:function(e){this.changeActiveValue(),e.preventDefault()},findPanel:function(e){return e?.closest(`[data-pc-name="accordionpanel"]`)},findHeader:function(e){return E(e,`[data-pc-name="accordionheader"]`)},findNextPanel:function(e){var t=arguments.length>1&&arguments[1]!==void 0&&arguments[1]?e:e.nextElementSibling;return t?T(t,`data-p-disabled`)?this.findNextPanel(t):this.findHeader(t):null},findPrevPanel:function(e){var t=arguments.length>1&&arguments[1]!==void 0&&arguments[1]?e:e.previousElementSibling;return t?T(t,`data-p-disabled`)?this.findPrevPanel(t):this.findHeader(t):null},findFirstPanel:function(){return this.findNextPanel(this.$pcAccordion.$el.firstElementChild,!0)},findLastPanel:function(){return this.findPrevPanel(this.$pcAccordion.$el.lastElementChild,!0)},changeActiveValue:function(){this.$pcAccordion.updateValue(this.$pcAccordionPanel.value)},changeFocusedPanel:function(e,t){w(this.findHeader(t))}},computed:{id:function(){return`${this.$pcAccordion.$id}_accordionheader_${this.$pcAccordionPanel.value}`},ariaControls:function(){return`${this.$pcAccordion.$id}_accordioncontent_${this.$pcAccordionPanel.value}`},attrs:function(){return u(this.asAttrs,this.a11yAttrs,this.ptmi(`root`,this.ptParams))},asAttrs:function(){return this.as===`BUTTON`?{type:`button`,disabled:this.$pcAccordionPanel.disabled}:void 0},a11yAttrs:function(){return{id:this.id,tabindex:this.$pcAccordion.tabindex,"aria-expanded":this.$pcAccordionPanel.active,"aria-controls":this.ariaControls,"data-pc-name":`accordionheader`,"data-p-disabled":this.$pcAccordionPanel.disabled,"data-p-active":this.$pcAccordionPanel.active,onFocus:this.onFocus,onKeydown:this.onKeydown}},ptParams:function(){return{context:{active:this.$pcAccordionPanel.active}}},dataP:function(){return b({active:this.$pcAccordionPanel.active})}},components:{ChevronUpIcon:R,ChevronDownIcon:O},directives:{ripple:C}};J.render=function(n,i,a,o,s,c){var d=l(`ripple`);return n.asChild?_(n.$slots,`default`,{key:1,class:t(n.cx(`root`)),active:c.$pcAccordionPanel.active,a11yAttrs:c.a11yAttrs,onClick:c.onClick}):r((f(),g(v(n.as),u({key:0,"data-p":c.dataP,class:n.cx(`root`),onClick:c.onClick},c.attrs),{default:e(function(){return[_(n.$slots,`default`,{active:c.$pcAccordionPanel.active}),_(n.$slots,`toggleicon`,{active:c.$pcAccordionPanel.active,class:t(n.cx(`toggleicon`))},function(){return[c.$pcAccordionPanel.active?(f(),g(v(c.$pcAccordion.$slots.collapseicon?c.$pcAccordion.$slots.collapseicon:c.$pcAccordion.collapseIcon?`span`:`ChevronUpIcon`),u({key:0,class:[c.$pcAccordion.collapseIcon,n.cx(`toggleicon`)],"aria-hidden":`true`},n.ptm(`toggleicon`,c.ptParams)),null,16,[`class`])):(f(),g(v(c.$pcAccordion.$slots.expandicon?c.$pcAccordion.$slots.expandicon:c.$pcAccordion.expandIcon?`span`:`ChevronDownIcon`),u({key:1,class:[c.$pcAccordion.expandIcon,n.cx(`toggleicon`)],"aria-hidden":`true`},n.ptm(`toggleicon`,c.ptParams)),null,16,[`class`]))]})]}),_:3},16,[`data-p`,`class`,`onClick`])),[[d]])};var Y=D.extend({name:`accordionpanel`,classes:{root:function(e){var t=e.instance,n=e.props;return[`p-accordionpanel`,{"p-accordionpanel-active":t.active,"p-disabled":n.disabled}]}}}),X={name:`AccordionPanel`,extends:{name:`BaseAccordionPanel`,extends:x,props:{value:{type:[String,Number],default:void 0},disabled:{type:Boolean,default:!1},as:{type:[String,Object],default:`DIV`},asChild:{type:Boolean,default:!1}},style:Y,provide:function(){return{$pcAccordionPanel:this,$parentInstance:this}}},inheritAttrs:!1,inject:[`$pcAccordion`],computed:{active:function(){return this.$pcAccordion.isItemActive(this.value)},attrs:function(){return u(this.a11yAttrs,this.ptmi(`root`,this.ptParams))},a11yAttrs:function(){return{"data-pc-name":`accordionpanel`,"data-p-disabled":this.disabled,"data-p-active":this.active}},ptParams:function(){return{context:{active:this.active}}}}};X.render=function(n,r,i,a,o,s){return n.asChild?_(n.$slots,`default`,{key:1,class:t(n.cx(`root`)),active:s.active,a11yAttrs:s.a11yAttrs}):(f(),g(v(n.as),u({key:0,class:n.cx(`root`)},s.attrs),{default:e(function(){return[_(n.$slots,`default`)]}),_:3},16,[`class`]))};var Z=D.extend({name:`accordion`,style:`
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
`,classes:{root:`p-accordion p-component`}}),Q={name:`Accordion`,extends:{name:`BaseAccordion`,extends:x,props:{value:{type:[String,Number,Array],default:void 0},multiple:{type:Boolean,default:!1},lazy:{type:Boolean,default:!1},tabindex:{type:Number,default:0},selectOnFocus:{type:Boolean,default:!1},expandIcon:{type:String,default:void 0},collapseIcon:{type:String,default:void 0},activeIndex:{type:[Number,Array],default:null}},style:Z,provide:function(){return{$pcAccordion:this,$parentInstance:this}}},inheritAttrs:!1,emits:[`update:value`,`update:activeIndex`,`tab-open`,`tab-close`,`tab-click`],data:function(){return{d_value:this.value}},watch:{value:function(e){this.d_value=e},activeIndex:{immediate:!0,handler:function(e){this.hasAccordionTab&&(this.d_value=this.multiple?e?.map(String):e?.toString())}}},methods:{isItemActive:function(e){return this.multiple?this.d_value?.includes(e):this.d_value===e},updateValue:function(e){var t=this.isItemActive(e);this.multiple?t?this.d_value=this.d_value.filter(function(t){return t!==e}):this.d_value?this.d_value.push(e):this.d_value=[e]:this.d_value=t?null:e,this.$emit(`update:value`,this.d_value),this.$emit(`update:activeIndex`,this.multiple?this.d_value?.map(Number):Number(this.d_value)),this.$emit(t?`tab-close`:`tab-open`,{originalEvent:void 0,index:Number(e)})},isAccordionTab:function(e){return e.type.name===`AccordionTab`},getTabProp:function(e,t){return e.props?e.props[t]:void 0},getKey:function(e,t){return this.getTabProp(e,`header`)||t},getHeaderPT:function(e,t){var n=this;return{root:u({onClick:function(e){return n.onTabClick(e,t)}},this.getTabProp(e,`headerProps`),this.getTabPT(e,`header`,t)),toggleicon:u(this.getTabProp(e,`headeractionprops`),this.getTabPT(e,`headeraction`,t))}},getContentPT:function(e,t){return{root:u(this.getTabProp(e,`contentProps`),this.getTabPT(e,`toggleablecontent`,t)),transition:this.getTabPT(e,`transition`,t),content:this.getTabPT(e,`content`,t)}},getTabPT:function(e,t,n){var r=this.tabs.length,i={props:e.props||{},parent:{instance:this,props:this.$props,state:this.$data},context:{index:n,count:r,first:n===0,last:n===r-1,active:this.isItemActive(`${n}`)}};return u(this.ptm(`accordiontab.${t}`,i),this.ptmo(this.getTabProp(e,`pt`),t,i))},onTabClick:function(e,t){this.$emit(`tab-click`,{originalEvent:e,index:t})}},computed:{tabs:function(){var e=this;return this.$slots.default().reduce(function(t,n){return e.isAccordionTab(n)?t.push(n):n.children&&n.children instanceof Array&&n.children.forEach(function(n){e.isAccordionTab(n)&&t.push(n)}),t},[])},hasAccordionTab:function(){return this.tabs.length}},components:{AccordionPanel:X,AccordionHeader:J,AccordionContent:K,ChevronUpIcon:R,ChevronRightIcon:j}};Q.render=function(n,r,i,o,l,d){var b=y(`AccordionHeader`),x=y(`AccordionContent`),S=y(`AccordionPanel`);return f(),m(`div`,u({class:n.cx(`root`)},n.ptmi(`root`)),[d.hasAccordionTab?(f(!0),m(s,{key:0},c(d.tabs,function(r,i){return f(),g(S,{key:d.getKey(r,i),value:`${i}`,pt:{root:d.getTabPT(r,`root`,i)},disabled:d.getTabProp(r,`disabled`)},{default:e(function(){return[h(b,{class:t(d.getTabProp(r,`headerClass`)),pt:d.getHeaderPT(r,i)},{toggleicon:e(function(e){return[e.active?(f(),g(v(n.$slots.collapseicon?n.$slots.collapseicon:n.collapseIcon?`span`:`ChevronDownIcon`),u({key:0,class:[n.collapseIcon,e.class],"aria-hidden":`true`},{ref_for:!0},d.getTabPT(r,`headericon`,i)),null,16,[`class`])):(f(),g(v(n.$slots.expandicon?n.$slots.expandicon:n.expandIcon?`span`:`ChevronUpIcon`),u({key:1,class:[n.expandIcon,e.class],"aria-hidden":`true`},{ref_for:!0},d.getTabPT(r,`headericon`,i)),null,16,[`class`]))]}),default:e(function(){return[r.children&&r.children.headericon?(f(),g(v(r.children.headericon),{key:0,isTabActive:d.isItemActive(`${i}`),active:d.isItemActive(`${i}`),index:i},null,8,[`isTabActive`,`active`,`index`])):p(``,!0),r.props&&r.props.header?(f(),m(`span`,u({key:1,ref_for:!0},d.getTabPT(r,`headertitle`,i)),a(r.props.header),17)):p(``,!0),r.children&&r.children.header?(f(),g(v(r.children.header),{key:2})):p(``,!0)]}),_:2},1032,[`class`,`pt`]),h(x,{pt:d.getContentPT(r,i)},{default:e(function(){return[(f(),g(v(r)))]}),_:2},1032,[`pt`])]}),_:2},1032,[`value`,`pt`,`disabled`])}),128)):_(n.$slots,`default`,{key:1})],16)};var $={class:`studio-schedule-items`},ee={__name:`StudioSchedule`,props:{days:Array,dayName:Function,episodeLabel:Function},setup(t){return(n,r)=>(f(),g(i(Q),{key:t.days[0]?.[0],value:[String(t.days[0]?.[0])],multiple:``,class:`studio-schedule`},{default:e(()=>[(f(!0),m(s,null,c(t.days,([n,r])=>(f(),g(i(X),{key:n,value:String(n)},{default:e(()=>[h(i(J),null,{default:e(()=>[d(`span`,null,a(t.dayName(n)),1),h(i(k),{value:r.length,severity:`secondary`},null,8,[`value`])]),_:2},1024),h(i(K),null,{default:e(()=>[d(`div`,$,[(f(!0),m(s,null,c(r,e=>(f(),g(A,{key:e.anime.id,anime:e.anime,meta:t.episodeLabel(e)},null,8,[`anime`,`meta`]))),128))])]),_:2},1024)]),_:2},1032,[`value`]))),128))]),_:1},8,[`value`]))}};export{ee as default};