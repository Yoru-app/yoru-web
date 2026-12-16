<script setup>
import { onMounted } from 'vue';
import bored from '../public/brand/bored.svg';

const props = defineProps({ title: { type: String, default: 'Страница не найдена' } });
onMounted(() => { document.title = '404 · ' + props.title + ' — Yoru'; });
</script>

<template>
  <section class="missing">
    <div class="playing-card" aria-hidden="true">
      <span class="rank">4<span>♦</span></span>
      <img :src="bored" alt="" width="256" height="256">
      <strong>404</strong>
      <span class="rank">4<span>♦</span></span>
    </div>

    <h1><span class="sr">404. </span>{{ title }}</h1>
    <p>Похоже, ссылка устарела или в адресе есть ошибка.</p>
    <div class="missing-actions">
      <a class="btn primary" href="#"><svg class="yl" aria-hidden="true"><use href="/yoru-icons.svg#home"/></svg>На главную</a>
      <a class="btn ghost" href="#catalog">В каталог</a>
    </div>
  </section>
</template>

<style scoped>
.missing {
  min-height: 68svh;
  display: grid;
  place-items: center;
  align-content: center;
  text-align: center;
  padding: clamp(36px, 7vh, 84px) 12px;
  --ink: #e7b666;
  background: radial-gradient(ellipse closest-side, #dfaa4c0d, transparent),
    radial-gradient(ellipse 75% 64%, var(--night) 22%, transparent 88%);
}
.playing-card {
  position:relative; isolation:isolate; display:grid; justify-items:center; align-content:center;
  width:min(73vw, 40svh, 300px); min-width:178px; aspect-ratio:2/3; margin:0 auto 28px;
  color:#f2c578; border:2px solid #e4b466; border-radius:6% / 4%;
  box-shadow:0 20px 46px #0005, inset 0 0 50px #c3892f12;
  background:url('../public/brand/frame-portrait.svg') center/100% 100% no-repeat, radial-gradient(#211b15,#0e0d0e 70%);
  transform:rotate(-4deg); container-type:inline-size;
}
.playing-card img {width:52%;height:auto;}
.playing-card strong {font:700 15cqw/1 var(--display);letter-spacing:.04em;}
.rank {position:absolute; left:13%;top:14%;font:700 10cqw/.95 Georgia,serif;}
.rank span {display:block;font-size:.8em;}
.rank:last-child {left:auto;top:auto;bottom:14%;right:13%;transform:rotate(180deg);}


.missing h1 { font: 650 clamp(20px, 3vw, 36px)/1.3 var(--display); margin: 0; }
.missing p { color: var(--muted); margin: 12px 0 26px; max-width: 46ch; }
.missing-actions { display: flex; justify-content: center; flex-wrap: wrap; gap: 12px; }
.missing-actions .yl { width: 18px; height: 18px; }
</style>
