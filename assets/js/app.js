/* ==========================================================================
   AL · Aluminium Land — 交互层
   零依赖。模块：
     01 工具函数
     02 顶栏 / 导航 / 滚动进度
     03 入场动效
     04 配列模拟器（拖拽 + 吸附 + 键盘操作）
     05 结构热点
     06 工艺步骤
     07 桌面预览（Canvas）
     08 配列卡（Canvas 导出）
     09 预约弹层（表单校验 + 本地暂存）
     10 通知条 / UTM
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- 01 工具函数 ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const store = {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(`al:${key}`);
        return raw === null ? fallback : JSON.parse(raw);
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(`al:${key}`, JSON.stringify(value)); } catch { /* 隐私模式静默失败 */ }
    },
  };

  // Canvas 绘制用的色板：与 CSS 变量保持一致（Apple HIG 黑白灰）
  const BRAND = {
    white: '#ffffff',
    black: '#000000',
    text: '#1d1d1f',
    muted: '#6e6e73',
    faint: '#86868b',
    surface: '#f5f5f7',
    surface2: '#ebebed',
    border: '#d2d2d7',
    red: '#c8342b', // 仅用于表单错误提示
  };

  /* ---------- 02 顶栏 / 导航 ---------- */
  const topbar = $('#topbar');
  const nav = $('#nav');
  const burger = $('.burger');
  const navLinks = $$('a', nav);
  const sections = $$('main section[id]');

  const onScrollBar = () => {
    topbar.classList.toggle('is-stuck', window.scrollY > 12);
  };
  onScrollBar();
  window.addEventListener('scroll', onScrollBar, { passive: true });

  const closeNav = () => {
    nav.classList.remove('is-open');
    burger.setAttribute('aria-expanded', 'false');
  };
  if (burger) {
    burger.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', String(open));
    });
    navLinks.forEach((a) => a.addEventListener('click', closeNav));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeNav();
    });
  }

  // 滚动高亮当前章节
  if ('IntersectionObserver' in window && sections.length) {
    const map = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const link = map.get(entry.target.id);
          if (!link) return;
          navLinks.forEach((a) => a.classList.remove('is-active'));
          link.classList.add('is-active');
        });
      },
      { rootMargin: '-45% 0px -50% 0px', threshold: 0 }
    );
    sections.forEach((s) => spy.observe(s));
  }

  /* ---------- 03 入场动效 ----------
     只有确认 IntersectionObserver 可用时才给 <html> 加 .js-anim；
     否则 CSS 保持「默认可见」，页面不会因为脚本问题变空白。 */

  // 首屏磁吸动画：等图片就绪后触发一次。
  // 样式里默认就是「吸合后」且完全可见的状态，动画只在加 .is-in 后播放——
  // 所以即使 JS 慢、动画时间轴被阻塞，产品图也不会消失。
  const heroSnap = $('[data-herosnap]');
  if (heroSnap) {
    // 动画总长 = PAD 延迟 0.5s + 1.4s = 1.9s。2.6s 后强制落到最终状态，
    // 不依赖动画时间轴是否真的走完（时间轴被阻塞时图片会永远停在透明的首帧）。
    const settle = () => {
      heroSnap.classList.remove('is-in');
      heroSnap.classList.add('is-done');
    };
    const fireHero = () => {
      heroSnap.classList.add('is-in');
      setTimeout(settle, 2600);
    };
    const imgs = $$('img', heroSnap);
    if (imgs.every((im) => im.complete)) {
      // 不用 requestAnimationFrame：页面未渲染时它不触发，
      // 会让动画永远不播（虽然图片仍然可见，但少了招牌动作）
      setTimeout(fireHero, 80);
    } else {
      let left = imgs.length;
      imgs.forEach((im) => {
        const done = () => {
          left -= 1;
          if (left <= 0) fireHero();
        };
        im.addEventListener('load', done, { once: true });
        im.addEventListener('error', done, { once: true });
      });
      setTimeout(fireHero, 1500); // 兜底
    }
  }

  const revealEls = [
    ...$$('[data-reveal]'),
    ...$$('[data-reveal-stage]'),
  ];
  if (!reduceMotion && 'IntersectionObserver' in window && revealEls.length) {
    const io = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -6% 0px' }
    );
    // 首屏内的元素立即显示，避免首帧空白
    const vh = window.innerHeight;
    revealEls.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < vh * 0.92) {
        el.classList.add('is-in');
      } else {
        io.observe(el);
      }
    });
    document.documentElement.classList.add('js-anim');
    // 兜底：3 秒后仍未出现的，直接显示
    setTimeout(() => {
      revealEls.forEach((el) => el.classList.add('is-in'));
    }, 3000);
  } else {
    revealEls.forEach((el) => el.classList.add('is-in'));
  }

  /* ---------- 03b 数字滚动 ----------
     结构段的大数字进入视口时从 0 滚到目标值。
     格式完全沿用原文（千分位逗号、小数位数），滚动结束后写回原始字符串。 */
  const countEls = $$('.num b');
  if (countEls.length && !reduceMotion && 'IntersectionObserver' in window) {
    const countIO = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          obs.unobserve(el);
          const raw = el.textContent.trim();
          const target = parseFloat(raw.replace(/,/g, ''));
          if (!Number.isFinite(target) || target === 0) return;
          const decimals = (raw.split('.')[1] || '').length;
          const useComma = raw.includes(',');
          const dur = 950;
          const t0 = performance.now();
          const step = (now) => {
            const p = Math.min(1, (now - t0) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            const v = target * eased;
            el.textContent = useComma
              ? Math.round(v).toLocaleString('en-US')
              : v.toFixed(decimals);
            if (p < 1) requestAnimationFrame(step);
            else el.textContent = raw;
          };
          requestAnimationFrame(step);
        });
      },
      { threshold: 0.5 }
    );
    countEls.forEach((el) => countIO.observe(el));
  }

  /* ---------- 04 配列模拟器 ---------- */
  const former = $('[data-former]');
  if (former) {
    const stage = $('[data-stage]', former);
    const mainImg = $('[data-main]', former);
    const pad = $('[data-pad]', former);
    const padImg = pad ? pad.querySelector('img') : null;
    const snap = $('[data-snap]', former);
    const dim = $('[data-dim]', former);
    const segs = $$('.seg__b', former);
    const out = {
      name: $('[data-out="name"]', former),
      keys: $('[data-out="keys"]', former),
      desk: $('[data-out="desk"]', former),
      desc: $('[data-out="desc"]', former),
    };

    const COPY = {
      right: {
        name: 'PAD 右置',
        keys: '83',
        desk: '完整配列',
        desc: '数字区在右侧补齐数字与运算符，财务、数据录入时右手不用横跨整把键盘。吸上是 83 键，键位与全尺寸习惯一致。',
      },
      left: {
        name: 'PAD 左置',
        keys: '83',
        desk: '完整配列 · 左置',
        desc: '数字区移到左边，左手敲数字、右手一直放在鼠标上。改表格、录数据时，手不用在键盘与鼠标之间来回切换。',
      },
      solo: {
        name: '只带主键区',
        keys: '68',
        desk: '紧凑',
        desc: '数字区取下单独收纳，主键区 68 键独立可用：完整 F 区与方向键都在，桌面立刻空出一块。',
      },
    };

    // 两模块的宽高比（含烘焙投影的透明边距，取自素材实际像素）
    // main-module.webp 1788×700 / pad-module.webp 549×879（主键区已 2× 超分，PAD 已做比例校正）
    const MAIN_RATIO = 1788 / 700;
    const PAD_RATIO = 549 / 879;
    // 高度比按「两块原始内容的行高相等」换算，让键帽看起来一样大
    const MAIN_H = 0.94;
    const PAD_H = 0.889;
    const GAP = 0.022; // 吸附间隙，占舞台宽度的比例

    let mode = store.get('form-mode', 'right');
    let dragging = false;
    let dragStartX = 0;
    let padLeftPx = 0;
    let geom = null;

    function measure() {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      let mainH = h * MAIN_H;
      let padH = h * PAD_H;
      let mainW = mainH * MAIN_RATIO;
      let padW = padH * PAD_RATIO;
      const gap = w * GAP;
      // 两块并排的总宽超过舞台时，按比例整体缩小，保证不溢出
      const total = mainW + padW + gap;
      const limit = w * 0.98;
      if (total > limit) {
        const k = (limit - gap) / (mainW + padW);
        mainH *= k;
        padH *= k;
        mainW *= k;
        padW *= k;
      }
      geom = { w, h, mainH, mainW, padH, padW };
      return geom;
    }

    function mainLeft(g) {
      // 主键区在整个配列中的水平位置：右置时靠左，左置时靠右
      const total = g.mainW + g.padW + g.w * GAP;
      const startX = (g.w - total) / 2;
      return { total, startX };
    }

    function applyMode(next, animate = true) {
      mode = next;
      const g = measure();
      const { startX } = mainLeft(g);
      const padGap = g.w * GAP;

      let mainX;
      let padX;
      if (mode === 'right') {
        mainX = startX;
        padX = startX + g.mainW + padGap;
      } else if (mode === 'left') {
        padX = startX;
        mainX = startX + g.padW + padGap;
      } else {
        // 只带主键区：主键区居中，PAD 淡出并移出舞台
        mainX = (g.w - g.mainW) / 2;
        padX = (g.w - g.mainW) / 2 + g.mainW + padGap * 2;
      }

      if (!animate) {
        mainImg.style.transition = 'none';
        pad.style.transition = 'none';
      }
      // 高度由 JS 统一控制：measure() 可能按舞台宽度整体缩小，
      // CSS 的固定百分比会与之脱节，导致两块重叠。
      mainImg.style.height = `${g.mainH}px`;
      pad.style.height = `${g.padH}px`;
      mainImg.style.left = `${mainX}px`;
      pad.style.left = `${padX}px`;
      pad.style.opacity = mode === 'solo' ? '0' : '1';
      pad.style.pointerEvents = mode === 'solo' ? 'none' : 'auto';
      pad.setAttribute('aria-hidden', mode === 'solo' ? 'true' : 'false');
      if (!animate) {
        // 强制重排后再恢复 transition
        void stage.offsetWidth;
        mainImg.style.transition = '';
        pad.style.transition = '';
      }

      const copy = COPY[mode];
      if (out.name) out.name.textContent = copy.name;
      if (out.keys) out.keys.textContent = copy.keys;
      if (out.desk) out.desk.textContent = copy.desk;
      if (out.desc) out.desc.textContent = copy.desc;

      segs.forEach((b) => {
        const on = b.dataset.mode === mode;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
      });

      if (dim) {
        dim.textContent =
          mode === 'solo' ? '68 KEYS · 主键区独立' : '83 KEYS · 68 + 15';
        dim.classList.add('is-on');
      }
      store.set('form-mode', mode);
    }

    function fireSnap() {
      if (!snap) return;
      const g = measure();
      const rect = pad.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      snap.style.left = `${rect.left - stageRect.left + rect.width / 2}px`;
      snap.classList.remove('is-fire');
      void snap.offsetWidth;
      snap.classList.add('is-fire');
    }

    segs.forEach((b) => {
      b.addEventListener('click', () => {
        if (mode === b.dataset.mode) return;
        applyMode(b.dataset.mode);
        if (b.dataset.mode !== 'solo') fireSnap();
      });
    });

    // 拖拽：按住 PAD 左右移动，松手后吸附到最近的合法位置
    const padWidth = () => pad.getBoundingClientRect().width;

    function pointerX(e) {
      return e.touches ? e.touches[0].clientX : e.clientX;
    }

    function onDragStart(e) {
      if (mode === 'solo') return;
      if (e.button !== undefined && e.button !== 0) return;
      dragging = true;
      dragStartX = pointerX(e);
      padLeftPx = parseFloat(pad.style.left) || 0;
      pad.classList.add('is-drag');
      pad.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    }

    function onDragMove(e) {
      if (!dragging) return;
      const g = measure();
      const dx = pointerX(e) - dragStartX;
      const next = clamp(
        padLeftPx + dx,
        -g.padW * 0.4,
        g.w - g.padW * 0.6
      );
      pad.style.left = `${next}px`;
      e.preventDefault();
    }

    function onDragEnd() {
      if (!dragging) return;
      dragging = false;
      pad.classList.remove('is-drag');
      const g = measure();
      const cur = parseFloat(pad.style.left) || 0;
      const { startX } = mainLeft(g);
      const padGap = g.w * GAP;
      const leftTarget = startX;
      const rightTarget = startX + g.mainW + padGap;
      const dLeft = Math.abs(cur - leftTarget);
      const dRight = Math.abs(cur - rightTarget);
      const nextMode = dLeft <= dRight ? 'left' : 'right';
      applyMode(nextMode);
      fireSnap();
    }

    pad.addEventListener('pointerdown', onDragStart);
    window.addEventListener('pointermove', onDragMove, { passive: false });
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);

    // 键盘操作：左右方向键切换形态
    pad.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        applyMode('left');
        fireSnap();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        applyMode('right');
        fireSnap();
      } else if (e.key === 'Escape' && mode === 'solo') {
        applyMode('right');
      }
    });

    // 初始与响应式重算
    // 立即执行：几何只依赖舞台尺寸与素材宽高比（常量），不需要等图片加载。
    // 之前等 img.complete，但主图是 loading="lazy"，在首屏外不滚到就不加载，
    // 会导致 applyMode 永远不执行、两块模块叠在 0,0。
    applyMode(mode, false);
    mainImg.addEventListener('load', () => applyMode(mode, false), { once: true });
    padImg.addEventListener('load', () => applyMode(mode, false), { once: true });

    let rAF = null;
    window.addEventListener('resize', () => {
      if (rAF) cancelAnimationFrame(rAF);
      rAF = requestAnimationFrame(() => applyMode(mode, false));
    });

    // 暴露给配列卡绘制使用
    window.__alFormer = {
      get mode() { return mode; },
      copy: COPY,
    };
  }

  /* ---------- 05 结构热点 ---------- */
  const hotPanel = $('[data-hotpanel]');
  if (hotPanel) {
    const DATA = [
      {
        n: '01',
        t: '四个磁吸点位，N52 磁体',
        d: '接缝处四个点位负责吸合，吸附力设计目标 600–900gf。靠近即自动对位，吸附后即可使用，不需要插线、不需要按开关。',
        g: '吸附力 600–900gf',
      },
      {
        n: '02',
        t: '14pin 接口，28 个镀金触点',
        d: '模块之间是纯矩阵电气延伸，不做通信握手：主键盘把电与矩阵信号一起递过去，数字区吸上即成为同一把键盘的一部分。50ms 内完成配列加载。',
        g: '14pin / 28 触点 / 50ms',
      },
      {
        n: '03',
        t: '四层叠装，上下盖都是铝',
        d: 'PBT 键帽、矮轴与定位板、PCB、CNC 铝壳，四层自上而下压合。上下盖都取自 6061 铝合金整块铣削，不是「上铝下塑」。',
        g: 'PBT / 定位板 / PCB / 6061 铝壳',
      },
      {
        n: '04',
        t: '机械限位，抗扭防散',
        d: '磁铁只负责吸住，拿起来一晃就会分开。主键区边缘的两个凸起卡进对面模块的凹槽，把「磁吸摆件」变成能拿起来走的模块键盘。',
        g: '凸起 + 凹槽 / 抗扭',
      },
    ];
    const els = {
      n: $('[data-hotn]', hotPanel),
      t: $('[data-hott]', hotPanel),
      d: $('[data-hotd]', hotPanel),
      g: $('[data-hotg]', hotPanel),
    };
    const hots = $$('[data-hot]');
    const setHot = (i) => {
      const item = DATA[i];
      if (!item) return;
      els.n.textContent = item.n;
      els.t.textContent = item.t;
      els.d.textContent = item.d;
      els.g.textContent = item.g;
      hots.forEach((b) => {
        const on = Number(b.dataset.hot) === i;
        b.classList.toggle('is-on', on);
        if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', String(on));
      });
    };
    hots.forEach((b) => {
      const i = Number(b.dataset.hot);
      b.addEventListener('click', () => setHot(i));
      b.addEventListener('mouseenter', () => setHot(i));
      b.addEventListener('focus', () => setHot(i));
    });
    setHot(0);
  }

  /* ---------- 06 工艺步骤 ---------- */
  const stepsRoot = $('[data-steps]');
  if (stepsRoot) {
    const steps = $$('.step', stepsRoot);
    const setStep = (i) => {
      steps.forEach((s, idx) => s.classList.toggle('is-on', idx === i));
    };
    steps.forEach((step, i) => {
      const btn = $('.step__b', step);
      btn.addEventListener('click', () => setStep(i));
      btn.addEventListener('mouseenter', () => setStep(i));
      btn.addEventListener('focus', () => setStep(i));
    });
    setStep(0);

    // 滚动到工艺段时自动轮播一次，节奏慢，不打扰
    if (!reduceMotion && 'IntersectionObserver' in window) {
      let timer = null;
      let idx = 0;
      let played = false;
      const play = () => {
        timer = setInterval(() => {
          idx = (idx + 1) % steps.length;
          setStep(idx);
        }, 2600);
      };
      const stop = () => {
        if (timer) clearInterval(timer);
        timer = null;
      };
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && !played) {
              played = true;
              play();
              setTimeout(() => {
                stop();
                setStep(0);
              }, 2600 * steps.length);
            }
          });
        },
        { threshold: 0.4 }
      );
      io.observe(stepsRoot);
      stepsRoot.addEventListener('pointerenter', stop);
    }
  }

  /* Canvas 圆角矩形：桌面预览与配列卡共用 */
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* ---------- 07 桌面预览 ---------- */
  const deskCanvas = $('[data-desk]');
  if (deskCanvas) {
    const ctx = deskCanvas.getContext('2d');
    const fileInput = $('[data-deskfile]');
    const badge = $('[data-deskbadge]');

    const state = {
      scale: Number(store.get('desk-scale', 42)),
      mode: store.get('desk-mode', 'full'),
      photo: null,
      photoAspect: 16 / 9,
      dx: 0,
      dy: 0,
      dragging: false,
      startX: 0,
      startY: 0,
      startDx: 0,
      startDy: 0,
    };

    const imgs = {
      full: new Image(),
      solo: new Image(),
    };
    let imgsReady = 0;
    const onImgReady = () => {
      imgsReady += 1;
      if (imgsReady >= 2) render();
    };
    ['full', 'solo'].forEach((key) => {
      const img = imgs[key];
      img.addEventListener('load', onImgReady, { once: true });
      img.addEventListener('error', onImgReady, { once: true });
      img.src =
        key === 'solo'
          ? 'assets/img/main-module.webp'
          : 'assets/img/hero-flat.webp';
    });

    const scaleInput = $('[data-desk-scale]');
    const scaleVal = $('[data-desk-val]');
    const modeBtns = $$('[data-desk-mode]');

    function setCanvasSize() {
      const canvasBox = deskCanvas.parentElement;
      const rect = canvasBox.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.round(rect.width));
      // 高度跟随容器（16:9 由 CSS aspect-ratio 决定），两者都对齐
      const h = Math.max(180, Math.round(rect.height || w / state.photoAspect));
      deskCanvas.width = Math.round(w * dpr);
      deskCanvas.height = Math.round(h * dpr);
      deskCanvas.style.height = '100%';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawTemplate() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = deskCanvas.width / dpr;
      const h = deskCanvas.height / dpr;
      // 中性灰桌面：比产品图深一档，白色键帽才立得住。不加渐变和纹理。
      ctx.fillStyle = '#e2e2e7';
      ctx.fillRect(0, 0, w, h);

      // 显示器示意
      ctx.fillStyle = '#d0d0d6';
      ctx.fillRect(w * 0.16, h * 0.07, w * 0.68, h * 0.33);
      ctx.fillStyle = '#c6c6cc';
      ctx.fillRect(w * 0.46, h * 0.40, w * 0.08, h * 0.05);

      // 鼠标垫示意
      ctx.fillStyle = '#d0d0d6';
      ctx.fillRect(w * 0.62, h * 0.63, w * 0.26, h * 0.24);

      ctx.fillStyle = BRAND.faint;
      ctx.font = `400 ${Math.round(w / 72)}px -apple-system, "PingFang SC", system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('示意桌面 · 上传照片替换', w * 0.03, h * 0.955);
    }

    function drawPhoto() {
      const w = deskCanvas.width / (Math.min(window.devicePixelRatio || 1, 2));
      const h = deskCanvas.height / (Math.min(window.devicePixelRatio || 1, 2));
      const img = state.photo;
      const ir = img.width / img.height;
      const cr = w / h;
      let dw;
      let dh;
      if (ir > cr) {
        dh = h;
        dw = h * ir;
      } else {
        dw = w;
        dh = w / ir;
      }
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }

    function drawKeyboard() {
      const w = deskCanvas.width / (Math.min(window.devicePixelRatio || 1, 2));
      const h = deskCanvas.height / (Math.min(window.devicePixelRatio || 1, 2));
      const img = state.mode === 'solo' ? imgs.solo : imgs.full;
      if (!img.complete || !img.naturalWidth) return;
      const kw = (w * state.scale) / 100;
      const kh = (kw * img.naturalHeight) / img.naturalWidth;
      const x = (w - kw) / 2 + state.dx;
      // 默认落在桌面下三分之一：离桌沿 8% 处，像真的摆在面前
      const baseY = h * 0.78 - kh / 2;
      const y = baseY + state.dy;

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = Math.max(10, kw * 0.03);
      ctx.shadowOffsetY = Math.max(5, kw * 0.016);
      ctx.drawImage(img, x, y, kw, kh);
      ctx.restore();

      // 尺寸标注
      ctx.save();
      const label = state.mode === 'solo' ? '68 键 · 主键区' : '83 键 · 68 + 15';
      const lx = clamp(x + kw / 2, w * 0.12, w * 0.88);
      const ly = clamp(y + kh + Math.round(w / 40), 0, h - 6);
      ctx.font = `500 ${Math.round(w / 66)}px -apple-system, "PingFang SC", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = BRAND.text;
      ctx.fillText(label, lx, ly);
      ctx.strokeStyle = BRAND.text;
      ctx.lineWidth = 1.5;
      const capY = ly - Math.round(w / 100) - 4;
      ctx.beginPath();
      ctx.moveTo(x + kw * 0.06, capY);
      ctx.lineTo(x + kw * 0.94, capY);
      ctx.stroke();
      [0.06, 0.94].forEach((p) => {
        ctx.beginPath();
        ctx.moveTo(x + kw * p, capY - 4);
        ctx.lineTo(x + kw * p, capY + 4);
        ctx.stroke();
      });
      ctx.restore();
    }

    function render() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = deskCanvas.width / dpr;
      const h = deskCanvas.height / dpr;
      ctx.clearRect(0, 0, w, h);
      if (state.photo) drawPhoto();
      else drawTemplate();
      drawKeyboard();
    }

    // 交互：拖动键盘
    function pointer(e) {
      const rect = deskCanvas.getBoundingClientRect();
      const p = e.touches ? e.touches[0] : e;
      return { x: p.clientX - rect.left, y: p.clientY - rect.top, ratio: rect.width };
    }

    deskCanvas.addEventListener('pointerdown', (e) => {
      state.dragging = true;
      const p = pointer(e);
      state.startX = p.x;
      state.startY = p.y;
      state.startDx = state.dx;
      state.startDy = state.dy;
      deskCanvas.classList.add('is-drag');
      deskCanvas.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    window.addEventListener('pointermove', (e) => {
      if (!state.dragging) return;
      const p = pointer(e);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = deskCanvas.width / dpr;
      const h = deskCanvas.height / dpr;
      state.dx = clamp(state.startDx + (p.x - state.startX), -w * 0.45, w * 0.45);
      state.dy = clamp(state.startDy + (p.y - state.startY), -h * 0.6, h * 0.22);
      render();
    });
    window.addEventListener('pointerup', () => {
      state.dragging = false;
      deskCanvas.classList.remove('is-drag');
    });

    // 缩放
    if (scaleInput) {
      scaleInput.value = String(state.scale);
      if (scaleVal) scaleVal.textContent = `${state.scale}%`;
      scaleInput.addEventListener('input', () => {
        state.scale = Number(scaleInput.value);
        if (scaleVal) scaleVal.textContent = `${state.scale}%`;
        store.set('desk-scale', state.scale);
        render();
      });
    }

    // 形态切换
    modeBtns.forEach((b) => {
      b.addEventListener('click', () => {
        state.mode = b.dataset.deskMode;
        modeBtns.forEach((x) => x.classList.toggle('is-on', x === b));
        store.set('desk-mode', state.mode);
        render();
      });
      if (b.dataset.deskMode === state.mode) b.classList.add('is-on');
      else b.classList.remove('is-on');
    });

    // 上传照片
    if (fileInput) {
      fileInput.addEventListener('change', () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        if (!/^image\//.test(file.type)) return;
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          state.photo = img;
          state.photoAspect = clamp(img.width / img.height, 0.9, 2.4);
          state.dx = 0;
          state.dy = 0;
          setCanvasSize();
          render();
          if (badge) badge.textContent = `你的桌面 · ${state.mode === 'solo' ? '68 键' : '83 键'}`;
          URL.revokeObjectURL(url);
        };
        img.onerror = () => URL.revokeObjectURL(url);
        img.src = url;
      });
    }

    // 重置
    const resetBtn = $('[data-desk-reset]');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.photo = null;
        state.photoAspect = 16 / 9;
        state.dx = 0;
        state.dy = 0;
        state.scale = 42;
        state.mode = 'full';
        if (scaleInput) scaleInput.value = '42';
        if (scaleVal) scaleVal.textContent = '42%';
        modeBtns.forEach((x) => x.classList.toggle('is-on', x.dataset.deskMode === 'full'));
        if (fileInput) fileInput.value = '';
        if (badge) badge.textContent = '示意桌面 · 可拖动键盘';
        setCanvasSize();
        render();
      });
    }

    // 保存
    const saveBtn = $('[data-desk-save]');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        deskCanvas.toBlob((blob) => {
          if (!blob) return;
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `AL-桌面预览-${state.mode === 'solo' ? '68键' : '83键'}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }, 'image/png');
      });
    }

    // 初始化
    setCanvasSize();
    render();
    let deskRAF = null;
    window.addEventListener('resize', () => {
      if (deskRAF) cancelAnimationFrame(deskRAF);
      deskRAF = requestAnimationFrame(() => {
        setCanvasSize();
        render();
      });
    });
  }

  /* ---------- 08 配列卡 ---------- */
  const cardModal = $('[data-cardmodal]');
  const cardCanvas = $('[data-cardcanvas]');
  if (cardModal && cardCanvas) {
    const ctx = cardCanvas.getContext('2d');
    const W = 1200;
    const H = 630;

    const cardImgFull = new Image();
    cardImgFull.src = 'assets/img/hero-flat.webp';
    const cardImgSolo = new Image();
    cardImgSolo.src = 'assets/img/main-module.webp';

    function drawCard() {
      const rect = cardCanvas.getBoundingClientRect();
      const cssW = rect.width || cardCanvas.parentElement?.getBoundingClientRect().width || W;
      // 设计稿 1200×630；渲染到「显示尺寸 × DPR」，但至少 2 倍，
      // 保证弹层里看着锐利、导出的 PNG 也够清晰。
      const scale = clamp(
        Math.max((cssW / W) * (window.devicePixelRatio || 1), 2),
        2,
        3
      );
      const nextW = Math.round(W * scale);
      const nextH = Math.round(H * scale);
      if (cardCanvas.width !== nextW || cardCanvas.height !== nextH) {
        cardCanvas.width = nextW;
        cardCanvas.height = nextH;
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingQuality = 'high';

      // 底：纯白，无网格
      ctx.fillStyle = BRAND.white;
      ctx.fillRect(0, 0, W, H);

      // 顶栏：黑色方块标志 + 名称
      ctx.fillStyle = BRAND.black;
      ctx.fillRect(64, 56, 44, 44);
      ctx.fillStyle = BRAND.white;
      ctx.textAlign = 'left';
      ctx.font = '700 17px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText('AL', 73, 85);

      ctx.fillStyle = BRAND.text;
      ctx.font = '600 15px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText('AL 安临', 122, 76);
      ctx.fillStyle = BRAND.muted;
      ctx.font = '400 12px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText('磁吸双模块矮轴键盘', 122, 96);

      // 右上：开团口令
      const code = currentCode();
      ctx.textAlign = 'right';
      ctx.fillStyle = BRAND.muted;
      ctx.font = '400 12px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText('首批 200 台 · 开团口令', W - 64, 72);
      ctx.fillStyle = BRAND.text;
      ctx.font = '600 28px ui-monospace, "SF Mono", Menlo, monospace';
      ctx.fillText(code, W - 64, 106);

      // 中部：键盘图，直接铺在白底上
      const mode = window.__alFormer ? window.__alFormer.mode : 'right';
      const img = mode === 'solo' ? cardImgSolo : cardImgFull;
      if (img.complete && img.naturalWidth) {
        const maxW = W - 200;
        const k = Math.min(maxW / img.naturalWidth, 250 / img.naturalHeight);
        const kw = img.naturalWidth * k;
        const kh = img.naturalHeight * k;
        ctx.drawImage(img, (W - kw) / 2, 176 + (250 - kh) / 2, kw, kh);
      }

      // 形态文案
      const COPY = (window.__alFormer && window.__alFormer.copy) || {
        right: { name: 'PAD 右置', keys: '83' },
        left: { name: 'PAD 左置', keys: '83' },
        solo: { name: '只带主键区', keys: '68' },
      };
      const info = COPY[mode];
      ctx.textAlign = 'center';
      ctx.fillStyle = BRAND.text;
      ctx.font = '600 40px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText(info.name, W / 2, 486);
      ctx.fillStyle = BRAND.muted;
      ctx.font = '400 14px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText(`${info.keys} 键 · 14pin 磁吸 · 6061 全铝 CNC`, W / 2, 514);

      // 底部：极淡一条线 + 链接
      ctx.strokeStyle = BRAND.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(64, 548);
      ctx.lineTo(W - 64, 548);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = BRAND.muted;
      ctx.font = '400 12px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText('aluminiumland.com', 64, 578);
      ctx.fillText('© 2026 武汉市安临电子科技有限公司', 64, 596);

      ctx.textAlign = 'right';
      ctx.fillStyle = BRAND.text;
      ctx.font = '600 12px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText('以铝，构建桌面秩序', W - 64, 578);
      ctx.fillStyle = BRAND.muted;
      ctx.font = '400 12px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.fillText('2027 年 2 月 14 日开团', W - 64, 596);
    }

    function currentCode() {
      const mode = window.__alFormer ? window.__alFormer.mode : 'right';
      const map = { right: 'AL-R83', left: 'AL-L83', solo: 'AL-S68' };
      return map[mode] || 'AL-R83';
    }

    function openCard() {
      openModal(cardModal);
      // 弹层布局完成后才有正确宽度，再绘制
      requestAnimationFrame(() => {
        drawCard();
        requestAnimationFrame(drawCard);
      });
    }

    const cardBtn = $('[data-card-open]');
    if (cardBtn) cardBtn.addEventListener('click', openCard);

    const cardSave = $('[data-card-save]');
    if (cardSave) {
      cardSave.addEventListener('click', () => {
        const mode = window.__alFormer ? window.__alFormer.mode : 'right';
        cardCanvas.toBlob((blob) => {
          if (!blob) return;
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `AL-配列卡-${mode}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }, 'image/png');
      });
    }

    const cardCopy = $('[data-card-copy]');
    if (cardCopy) {
      cardCopy.addEventListener('click', async () => {
        const text = `AL 磁吸双模块矮轴键盘 · 开团口令 ${currentCode()} · https://aluminiumland.com/#launch`;
        const done = () => {
          cardCopy.textContent = '已复制';
          setTimeout(() => { cardCopy.textContent = '复制开团口令'; }, 1800);
        };
        try {
          await navigator.clipboard.writeText(text);
          done();
        } catch {
          const ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); done(); } catch { /* 忽略 */ }
          ta.remove();
        }
      });
    }

    window.__alCard = { draw: drawCard };
  }

  /* ---------- 09 键帽雨（小游戏） ----------
     玩法：键帽从上方落下，按下对应字符把它打掉。
     三种形态对应三种「数字区位置」——solo 只有主键区，right 数字区在右，
     left 数字区在左。键帽落点跟着形态走，玩家能直接感受到差别。

     布局按舞台的实际 CSS 尺寸计算（1 逻辑单位 = 1 CSS 像素），
     这样键帽在手机上不会因为固定 1200 宽而被缩得看不清。 */
  const gameEl = $('[data-game]');
  if (gameEl) {
    const canvas = $('[data-game-canvas]', gameEl);
    const ctx = canvas.getContext('2d');
    const stage = canvas.parentElement;
    const panel = $('[data-g-panel]', gameEl);
    const panelK = $('[data-g-panel-k]', gameEl);
    const panelT = $('[data-g-panel-t]', gameEl);
    const panelD = $('[data-g-panel-d]', gameEl);
    const elScore = $('[data-g-score]', gameEl);
    const elCombo = $('[data-g-combo]', gameEl);
    const elMiss = $('[data-g-miss]', gameEl);
    const elMode = $('[data-g-mode]', gameEl);
    const elTime = $('[data-g-time]', gameEl);
    const tip = $('[data-g-tip]', gameEl);
    const padEl = $('[data-g-pad]', gameEl);
    const padAlpha = $('[data-g-pad-alpha]', gameEl);
    const padNum = $('[data-g-pad-num]', gameEl);
    const btnStart = $('[data-g-start]', gameEl);
    const btnRestart = $('[data-g-restart]', gameEl);
    const btnQuit = $('[data-g-quit]', gameEl);
    const modeBtns = $$('[data-g-pick]', gameEl);

    const DURATION = 60;
    const MAX_MISS = 10;
    const ALPHA = 'abcdefghijklmnopqrstuvwxyz';
    const NUM = '0123456789';

    // 布局：按舞台实际尺寸重算
    const L = { W: 1200, H: 620, KEY: 72, FLOOR: 590, dpr: 1 };

    // zones 用宽度占比表示，随舞台宽度自适应
    const MODES = {
      solo: {
        name: '单手',
        label: '只带主键区',
        zones: { main: [0.14, 0.86] },
        tip: '只带主键区：数字区不在桌上，只有字母会掉。',
      },
      right: {
        name: '右置',
        label: 'PAD 右置',
        zones: { main: [0.05, 0.69], num: [0.76, 0.95] },
        tip: '数字区在右边：右手要在数字区与鼠标之间来回换，试试看你能撑多久。',
      },
      left: {
        name: '左置',
        label: 'PAD 左置',
        zones: { num: [0.05, 0.24], main: [0.31, 0.95] },
        tip: '数字区在左边：左手敲数字，右手可以一直放在鼠标上。',
      },
    };

    const st = {
      running: false,
      mode: 'solo',
      t: 0,
      last: 0,
      spawnT: 0,
      keys: [],
      pops: [],
      parts: [],
      score: 0,
      combo: 0,
      maxCombo: 0,
      hit: 0,
      miss: 0,
      wrong: 0,
      shake: 0,
      raf: 0,
    };

    function layout() {
      const r = stage.getBoundingClientRect();
      const w = Math.max(300, Math.round(r.width));
      const h = Math.max(240, Math.round(r.height));
      L.W = w;
      L.H = h;
      L.KEY = Math.round(clamp(w * 0.066, 46, 78));
      L.FLOOR = h - 30;
      L.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * L.dpr);
      canvas.height = Math.round(h * L.dpr);
    }

    // 速度按「每秒落几个屏幕高」算，不同舞台高度下落时长一致
    const speedAt = (t) => (0.17 + t * 0.0042) * L.H;
    const intervalAt = (t) => Math.max(300, 950 - t * 10.5);

    function pickChar(pool) {
      const onScreen = new Set(st.keys.map((k) => k.ch));
      for (let i = 0; i < 12; i++) {
        const c = pool[Math.floor(Math.random() * pool.length)];
        if (!onScreen.has(c)) return c;
      }
      return pool[Math.floor(Math.random() * pool.length)];
    }

    function spawn() {
      const m = MODES[st.mode];
      const zoneNames = Object.keys(m.zones);
      const zn = zoneNames[Math.floor(Math.random() * zoneNames.length)];
      const [f1, f2] = m.zones[zn];
      const x1 = f1 * L.W;
      const x2 = f2 * L.W;
      const pool = zn === 'num' ? NUM : ALPHA;
      const ch = pickChar(pool);
      const x = x1 + Math.random() * Math.max(0, x2 - x1 - L.KEY);
      st.keys.push({ ch, x, y: -L.KEY, zone: zn });
    }

    function hitKey(k) {
      st.keys.splice(st.keys.indexOf(k), 1);
      st.hit += 1;
      st.combo += 1;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      st.score += Math.round(10 * (1 + Math.min(st.combo, 40) * 0.1));
      st.pops.push({ ch: k.ch, x: k.x, y: k.y, life: 0.18 });
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * 6.283;
        const v = 90 + Math.random() * 240;
        st.parts.push({
          x: k.x + L.KEY / 2,
          y: k.y + L.KEY / 2,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 60,
          life: 0.5 + Math.random() * 0.3,
          max: 0.8,
          s: 3 + Math.random() * 5,
        });
      }
      syncHud();
    }

    function missKey(k) {
      st.keys.splice(st.keys.indexOf(k), 1);
      st.miss += 1;
      st.combo = 0;
      st.shake = 0.28;
      syncHud();
    }

    function syncHud() {
      elScore.textContent = String(st.score);
      elCombo.textContent = String(st.combo);
      elMiss.textContent = String(st.miss);
      elMode.textContent = MODES[st.mode].name;
    }

    /* ---- 绘制 ---- */
    function rr(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawKeycap(x, y, ch, alpha = 1) {
      const K = L.KEY;
      const r = Math.round(K * 0.13);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      rr(x + 2, y + Math.round(K * 0.08), K - 4, K - 2, r);
      ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + K);
      g.addColorStop(0, '#fbfbfc');
      g.addColorStop(1, '#e3e3e8');
      ctx.fillStyle = g;
      rr(x, y, K, K, r);
      ctx.fill();
      ctx.strokeStyle = '#c6c6cc';
      ctx.lineWidth = 1;
      rr(x + 0.5, y + 0.5, K - 1, K - 1, r);
      ctx.stroke();
      ctx.fillStyle = '#1d1d1f';
      ctx.font = `600 ${Math.round(K * 0.44)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, x + K / 2, y + K / 2 + 2);
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
      ctx.clearRect(0, 0, L.W, L.H);

      let ox = 0;
      if (st.shake > 0) ox = Math.sin(st.shake * 70) * 7 * (st.shake / 0.28);
      ctx.save();
      ctx.translate(ox, 0);

      // 分区底色与标签：让玩家看到数字区在哪一侧
      const m = MODES[st.mode];
      ctx.font = '600 12px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      Object.entries(m.zones).forEach(([name, [f1, f2]]) => {
        const x1 = f1 * L.W;
        const x2 = f2 * L.W;
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.fillRect(x1 - 10, 0, x2 - x1 + 20, L.FLOOR);
        ctx.fillStyle = 'rgba(255,255,255,0.36)';
        ctx.fillText(name === 'num' ? '数字区' : '主键区', x1 - 2, 12);
      });

      // 桌面线
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, L.FLOOR, L.W, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.font = '400 12px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('桌面', L.W - 14, L.FLOOR - 8);

      st.keys.forEach((k) => drawKeycap(k.x, k.y, k.ch));

      st.pops.forEach((p) => {
        const t = 1 - p.life / 0.18;
        const size = L.KEY * (1 + t * 0.35);
        drawKeycap(p.x - (size - L.KEY) / 2, p.y - (size - L.KEY) / 2, p.ch, 1 - t);
      });

      st.parts.forEach((p) => {
        ctx.fillStyle = `rgba(255,255,255,${Math.max(0, p.life / p.max) * 0.9})`;
        ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      });

      ctx.restore();

      if (st.combo >= 5) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = '600 14px -apple-system, "PingFang SC", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`连击 ${st.combo}`, 20, L.FLOOR - 10);
      }
    }

    function tick(now) {
      if (!st.running) return;
      const dt = Math.min(0.05, (now - st.last) / 1000);
      st.last = now;
      st.t += dt;

      const left = Math.max(0, DURATION - st.t);
      elTime.textContent = String(Math.ceil(left));

      st.spawnT -= dt * 1000;
      if (st.spawnT <= 0) {
        spawn();
        st.spawnT = intervalAt(st.t);
      }

      const v = speedAt(st.t);
      for (let i = st.keys.length - 1; i >= 0; i--) {
        const k = st.keys[i];
        k.y += v * dt;
        if (k.y + L.KEY >= L.FLOOR) missKey(k);
      }

      for (let i = st.pops.length - 1; i >= 0; i--) {
        st.pops[i].life -= dt;
        if (st.pops[i].life <= 0) st.pops.splice(i, 1);
      }
      for (let i = st.parts.length - 1; i >= 0; i--) {
        const p = st.parts[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 520 * dt;
        p.life -= dt;
        if (p.life <= 0) st.parts.splice(i, 1);
      }
      if (st.shake > 0) st.shake = Math.max(0, st.shake - dt);

      draw();

      if (left <= 0 || st.miss >= MAX_MISS) {
        finish(left <= 0 ? 'time' : 'miss');
        return;
      }
      st.raf = requestAnimationFrame(tick);
    }

    /* ---- 流程 ---- */
    function reset() {
      st.t = 0;
      st.keys = [];
      st.pops = [];
      st.parts = [];
      st.score = 0;
      st.combo = 0;
      st.maxCombo = 0;
      st.hit = 0;
      st.miss = 0;
      st.wrong = 0;
      st.shake = 0;
      st.spawnT = 0;
      elTime.textContent = String(DURATION);
      syncHud();
    }

    function start() {
      layout();
      reset();
      st.running = true;
      st.last = performance.now();
      panel.hidden = true;
      if (btnRestart) btnRestart.hidden = true;
      if (btnQuit) btnQuit.hidden = false;
      tip.textContent = MODES[st.mode].tip;
      // 游戏进行时收起提示条，别挡操作区
      document.documentElement.classList.add('is-playing');
      st.raf = requestAnimationFrame(tick);
    }

    function finish(reason) {
      st.running = false;
      cancelAnimationFrame(st.raf);
      const total = st.hit + st.wrong;
      const acc = total > 0 ? Math.round((st.hit / total) * 100) : 0;
      panelK.textContent = reason === 'time' ? '时间到' : '漏掉太多了';
      panelT.textContent = `${st.score} 分`;
      panelD.innerHTML =
        `打掉 <b>${st.hit}</b> 颗 · 准确率 <b>${acc}%</b> · 最高连击 <b>${st.maxCombo}</b> · 漏掉 <b>${st.miss}</b> 颗` +
        `<br>刚才用的是「${MODES[st.mode].label}」。换一种形态再来一局，对比一下手感。`;
      btnStart.textContent = '再来一局';
      panel.hidden = false;
      if (btnRestart) btnRestart.hidden = true;
      if (btnQuit) btnQuit.hidden = true;
      document.documentElement.classList.remove('is-playing');
      draw();
    }

    function stop() {
      st.running = false;
      cancelAnimationFrame(st.raf);
      document.documentElement.classList.remove('is-playing');
      panelK.textContent = '键帽雨';
      panelT.textContent = '选一种形态，开打。';
      panelD.textContent =
        '数字键区会单独掉「数字键帽」。想清楚你选的是哪种形态——这决定了它落在哪边。';
      btnStart.textContent = '开始';
      panel.hidden = false;
      if (btnRestart) btnRestart.hidden = true;
      if (btnQuit) btnQuit.hidden = true;
      tip.textContent = '数字区在右边时，右手要在键盘和鼠标之间来回换；换到左边，左手敲数字、右手一直在鼠标上——试试看哪种更顺手。';
      draw();
    }

    /* ---- 输入 ---- */
    function press(ch) {
      if (!st.running) return false;
      let target = null;
      st.keys.forEach((k) => {
        if (k.ch === ch && (!target || k.y > target.y)) target = k;
      });
      if (target) {
        hitKey(target);
        return true;
      }
      st.wrong += 1;
      st.combo = 0;
      st.shake = 0.2;
      syncHud();
      return false;
    }

    document.addEventListener('keydown', (e) => {
      if (!st.running) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.isComposing || e.key === 'Process') {
        tip.textContent = '检测到输入法开启——请切到英文输入，否则按键识别不到。';
        return;
      }
      if (e.key === 'Escape') {
        stop();
        return;
      }
      const ch = e.key.length === 1 ? e.key.toLowerCase() : '';
      if (!ch) return;
      const pool = st.mode === 'solo' ? ALPHA : ALPHA + NUM;
      if (!pool.includes(ch)) return;
      e.preventDefault();
      press(ch);
      flashPadKey(ch);
    });

    /* ---- 触屏键盘 ----
       除了按 pointer 粗细判断，还监听首次触摸兜底：
       有些设备（或桌面浏览器的设备模拟）不报告 coarse，但用户确实在点屏幕。 */
    let padBuilt = false;
    function buildPad() {
      if (padBuilt || !padEl) return;
      padBuilt = true;
      padEl.hidden = false;
      const mk = (row, chars) => {
        if (!row) return;
        row.innerHTML = '';
        chars.split('').forEach((c) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'gkey';
          b.textContent = c;
          b.dataset.ch = c;
          b.addEventListener('click', () => {
            press(c);
            b.classList.add('is-hit');
            setTimeout(() => b.classList.remove('is-hit'), 120);
          });
          row.appendChild(b);
        });
      };
      mk(padAlpha, 'qwertyuiopasdfghjklzxcvbnm');
      mk(padNum, '0123456789');
      if (padNum) padNum.style.display = st.mode === 'solo' ? 'none' : '';
    }

    if (window.matchMedia('(pointer: coarse)').matches) buildPad();
    stage.addEventListener('touchstart', buildPad, { once: true, passive: true });

    function flashPadKey(ch) {
      if (!padBuilt || !padEl) return;
      const b = $(`.gkey[data-ch="${ch}"]`, padEl);
      if (!b) return;
      b.classList.add('is-hit');
      setTimeout(() => b.classList.remove('is-hit'), 110);
    }

    /* ---- 绑定 ---- */
    modeBtns.forEach((b) => {
      b.addEventListener('click', () => {
        st.mode = b.dataset.gPick;
        modeBtns.forEach((x) => x.classList.toggle('is-on', x === b));
        elMode.textContent = MODES[st.mode].name;
        if (padNum) padNum.style.display = st.mode === 'solo' ? 'none' : '';
        if (!st.running) draw();
      });
    });
    btnStart.addEventListener('click', start);
    // 「再来一局」按钮是可选的：有些页面只用面板里的开始按钮
    if (btnRestart) btnRestart.addEventListener('click', start);
    if (btnQuit) btnQuit.addEventListener('click', stop);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && st.running) stop();
    });

    let rAF = 0;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(rAF);
      rAF = requestAnimationFrame(() => {
        layout();
        // 窗口变化后把场上键帽收回可视范围
        st.keys.forEach((k) => {
          k.x = clamp(k.x, 0, Math.max(0, L.W - L.KEY));
        });
        if (!st.running) draw();
      });
    });

    layout();
    syncHud();

    window.__alGame = {
      keys: () => st.keys.map((k) => ({ ch: k.ch, x: Math.round(k.x), y: Math.round(k.y), zone: k.zone })),
      state: () => ({ running: st.running, mode: st.mode, t: +st.t.toFixed(2), score: st.score, hit: st.hit, miss: st.miss, wrong: st.wrong, combo: st.combo }),
      layout: () => ({ ...L }),
      press,
    };
  }

  /* ---------- 09b 浮层与表单 ---------- */
  const modal = $('[data-modal]');
  let lastFocus = null;

  function openModal(el) {
    if (!el) return;
    lastFocus = document.activeElement;
    el.hidden = false;
    document.body.style.overflow = 'hidden';
    const first = el.querySelector('input, select, button:not([data-modal-close])');
    setTimeout(() => first && first.focus({ preventScroll: true }), 40);
  }

  function closeModal(el) {
    if (!el) return;
    el.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  $$('[data-modal-close]').forEach((el) => {
    el.addEventListener('click', () => closeModal(el.closest('.modal')));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    $$('.modal').forEach((m) => {
      if (!m.hidden) closeModal(m);
    });
  });

  // 焦点圈定：Tab 在弹层内循环
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const open = $$('.modal').find((m) => !m.hidden);
    if (!open) return;
    const focusables = $$(
      'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
      open
    ).filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // 预约按钮
  const form = $('[data-form]');
  const doneBox = $('[data-done]');
  const doneMsg = $('[data-done-msg]');

  $$('[data-reserve]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!modal) return;
      openModal(modal);
      if (form) {
        const pre = $('#f-mode');
        if (pre && window.__alFormer) pre.value = window.__alFormer.mode;
      }
    });
  });

  if (form) {
    const fields = {
      name: $('#f-name'),
      contact: $('#f-contact'),
      agree: form.querySelector('[name="agree"]'),
    };

    const setErr = (key, msg) => {
      const errEl = $(`[data-err="${key}"]`, form);
      const wrap = errEl ? errEl.closest('.field') : null;
      if (errEl) {
        errEl.textContent = msg || '';
        errEl.classList.toggle('is-on', Boolean(msg));
      }
      if (wrap) wrap.classList.toggle('is-bad', Boolean(msg));
    };

    const validate = () => {
      let ok = true;
      const name = fields.name.value.trim();
      const contact = fields.contact.value.trim();

      if (name.length < 1) {
        setErr('name', '留个称呼，方便开团时招呼你');
        ok = false;
      } else setErr('name', '');

      const isPhone = /^1[3-9]\d{9}$/.test(contact);
      const isWechat = /^[a-zA-Z][-_a-zA-Z0-9]{5,19}$/.test(contact);
      const isMail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
      if (!contact) {
        setErr('contact', '留一个能收到通知的微信或手机号');
        ok = false;
      } else if (!isPhone && !isWechat && !isMail) {
        setErr('contact', '看起来不像手机号或微信号，检查一下');
        ok = false;
      } else setErr('contact', '');

      if (!fields.agree.checked) {
        setErr('agree', '先确认这是一次演示提交');
        ok = false;
      } else setErr('agree', '');

      return ok;
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!validate()) {
        const bad = form.querySelector('.field.is-bad input, .field.is-bad select');
        if (bad) bad.focus({ preventScroll: true });
        return;
      }
      const data = {
        name: fields.name.value.trim(),
        contact: fields.contact.value.trim(),
        city: ($('#f-city') || {}).value || '',
        mode: ($('#f-mode') || {}).value || 'right',
        desk: ($('#f-desk') || {}).value || '',
        utm: window.__alUTM || {},
        at: new Date().toISOString(),
      };
      // 演示：只留本机
      const list = store.get('reservations', []);
      list.push(data);
      store.set('reservations', list);

      const modeName = { right: 'PAD 右置', left: 'PAD 左置', solo: '只带主键区' }[data.mode] || '';
      if (doneMsg) {
        doneMsg.textContent = `${data.name}，记下了${modeName ? `（${modeName}）` : ''}。正式开团前，我们会在开团前 7 天与开团当天各提醒一次。`;
      }
      form.hidden = true;
      if (doneBox) doneBox.hidden = false;
    });

    // 输入时清除错误
    ['name', 'contact'].forEach((k) => {
      fields[k].addEventListener('input', () => setErr(k, ''));
    });
    fields.agree.addEventListener('change', () => setErr('agree', ''));

    const again = $('[data-done-again]');
    if (again) {
      again.addEventListener('click', () => {
        form.reset();
        form.hidden = false;
        if (doneBox) doneBox.hidden = true;
        Object.keys(fields).forEach((k) => setErr(k, ''));
        fields.name.focus({ preventScroll: true });
      });
    }
  }

  /* ---------- 10 键位节拍（音游） ----------
     四条轨道：左手 D、F，右手 J、K。音符落到判定线时按下去。
     声音用 Web Audio 实时合成，不加载任何音频文件：
       · 每条轨道一个音（D=C4 F=E4 J=G4 K=A4），从左到右依次升高，
         所以敲出来的本身就是一段上行琶音
       · 每拍一个低频鼓点，给节奏打底 */
  const rhythmEl = $('[data-rhythm]');
  if (rhythmEl) {
    const canvas = $('[data-rhythm-canvas]', rhythmEl);
    const ctx = canvas.getContext('2d');
    const stage = canvas.parentElement;
    const panel = $('[data-r-panel]', rhythmEl);
    const panelK = $('[data-r-panel-k]', rhythmEl);
    const panelT = $('[data-r-panel-t]', rhythmEl);
    const panelD = $('[data-r-panel-d]', rhythmEl);
    const elScore = $('[data-r-score]', rhythmEl);
    const elCombo = $('[data-r-combo]', rhythmEl);
    const elAcc = $('[data-r-acc]', rhythmEl);
    const elJudge = $('[data-r-judge]', rhythmEl);
    const elProg = $('[data-r-prog]', rhythmEl);
    const tip = $('[data-r-tip]', rhythmEl);
    const padEl = $('[data-r-pad]', rhythmEl);
    const btnStart = $('[data-r-start]', rhythmEl);
    const btnQuit = $('[data-r-quit]', rhythmEl);
    const diffBtns = $$('[data-r-pick]', rhythmEl);
    const padKeys = $$('[data-r-lane]', rhythmEl);

    const LANES = ['D', 'F', 'J', 'K'];
    const KEYS = ['d', 'f', 'j', 'k'];
    const FREQ = [261.63, 329.63, 392.0, 440.0]; // C4 E4 G4 A4
    const PERFECT = 0.065;
    const GOOD = 0.135;
    const MISS_AFTER = 0.17;
    const LEAD_IN = 1.3; // 开局预备时间
    const SPEED = 400; // 音符下落速度 px/s

    const DIFF = {
      easy: { bpm: 100, beats: 56, double: 0.0, label: '慢' },
      normal: { bpm: 120, beats: 72, double: 0.28, label: '中' },
      hard: { bpm: 140, beats: 88, double: 0.5, label: '快' },
    };

    // 确定性伪随机：同一难度每次谱面一致，便于练习与验收
    const rnd = (n) => {
      const x = Math.sin(n * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };

    const L = { W: 1000, H: 560, lineY: 440, laneW: 0, dpr: 1 };

    const st = {
      running: false,
      diff: store.get('rhythm-diff', 'easy'),
      t0: 0,
      total: 0,
      notes: [],
      beats: [],
      nextBeat: 0,
      score: 0,
      combo: 0,
      maxCombo: 0,
      perfect: 0,
      good: 0,
      miss: 0,
      fx: [],
      lastJudge: '',
      lastJudgeAt: 0,
      raf: 0,
    };

    /* ---- 声音 ---- */
    let ac = null;
    function ensureAudio() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          try { ac = new AC(); } catch { ac = null; }
        }
      }
      if (ac && ac.state === 'suspended') ac.resume();
      return ac;
    }

    function tone(freq, dur, type, vol) {
      if (!ac) return;
      const t = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    }

    const hitSound = (lane) => tone(FREQ[lane], 0.3, 'triangle', 0.17);
    const kickSound = () => tone(62, 0.13, 'sine', 0.22);
    const missSound = () => tone(110, 0.1, 'sawtooth', 0.05);
    const emptySound = (lane) => tone(FREQ[lane] * 0.5, 0.07, 'sine', 0.04);

    /* ---- 谱面 ---- */
    function makeChart(d) {
      const beat = 60 / d.bpm;
      const notes = [];
      const beats = [];
      // 左右手交替的旋律型，避免单手连打
      const seq = [0, 2, 1, 3, 2, 0, 3, 1];
      for (let b = 0; b < d.beats; b++) {
        const t = LEAD_IN + b * beat;
        beats.push(t);
        const lane = seq[b % seq.length];
        notes.push({ t, lane, done: false });
        if (rnd(b + 1) < d.double) {
          notes.push({ t, lane: (lane + 2) % 4, done: false });
        }
      }
      notes.sort((a, b) => a.t - b.t);
      return { notes, beats, total: LEAD_IN + d.beats * beat + 1.2 };
    }

    /* ---- 布局 ---- */
    function layout() {
      const r = stage.getBoundingClientRect();
      const w = Math.max(300, Math.round(r.width));
      const h = Math.max(240, Math.round(r.height));
      L.W = w;
      L.H = h;
      L.lineY = Math.round(h * 0.79);
      L.laneW = w / 4;
      L.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * L.dpr);
      canvas.height = Math.round(h * L.dpr);
    }

    function laneX(lane) {
      return lane * L.laneW + L.laneW / 2;
    }

    /* ---- 判定 ---- */
    function judge(lane) {
      if (!st.running) return;
      const t = (performance.now() - st.t0) / 1000;
      let best = null;
      let bestD = Infinity;
      st.notes.forEach((n) => {
        if (n.done || n.lane !== lane) return;
        const d = Math.abs(n.t - t);
        if (d < bestD) { bestD = d; best = n; }
      });

      if (!best || bestD > GOOD) {
        emptySound(lane);
        st.fx.push({ lane, kind: 'empty', life: 0.18 });
        return;
      }

      best.done = true;
      const perfect = bestD <= PERFECT;
      if (perfect) {
        st.perfect += 1;
        st.score += Math.round(100 * (1 + Math.min(st.combo, 30) * 0.05));
      } else {
        st.good += 1;
        st.score += Math.round(50 * (1 + Math.min(st.combo, 30) * 0.05));
      }
      st.combo += 1;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      st.lastJudge = perfect ? 'PERFECT' : 'GOOD';
      st.lastJudgeAt = t;
      hitSound(lane);
      st.fx.push({ lane, kind: perfect ? 'perfect' : 'good', life: 0.34 });
      syncHud();
    }

    function missNote() {
      st.miss += 1;
      st.combo = 0;
      st.lastJudge = 'MISS';
      st.lastJudgeAt = (performance.now() - st.t0) / 1000;
      missSound();
      syncHud();
    }

    function syncHud() {
      const total = st.perfect + st.good + st.miss;
      elScore.textContent = String(st.score);
      elCombo.textContent = String(st.combo);
      elAcc.textContent = total ? `${Math.round(((st.perfect + st.good * 0.5) / total) * 100)}%` : '—';
      elJudge.textContent = st.lastJudge || '准备';
    }

    /* ---- 绘制 ---- */
    function draw(t) {
      ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
      ctx.clearRect(0, 0, L.W, L.H);

      // 轨道分隔与标签
      ctx.font = '600 13px -apple-system, "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 4; i++) {
        const x = i * L.laneW;
        if (i > 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.fillRect(Math.round(x) - 1, 0, 1, L.H);
        }
        ctx.fillStyle = i < 2 ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.3)';
        ctx.fillText(LANES[i], x + L.laneW / 2, L.H - 16);
      }

      // 判定线
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(0, L.lineY, L.W, 2);

      // 音符
      const noteW = Math.min(L.laneW * 0.72, 120);
      const noteH = Math.max(16, Math.round(L.H * 0.036));
      st.notes.forEach((n) => {
        if (n.done) return;
        const dy = (n.t - t) * SPEED;
        const y = L.lineY - dy;
        if (y < -noteH || y > L.H) return;
        const x = laneX(n.lane) - noteW / 2;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y - noteH / 2, noteW, noteH);
      });

      // 击中反馈
      st.fx.forEach((f) => {
        const p = 1 - f.life / (f.kind === 'empty' ? 0.18 : 0.34);
        const cx = laneX(f.lane);
        if (f.kind === 'empty') {
          ctx.fillStyle = `rgba(255,255,255,${0.14 * (1 - p)})`;
          ctx.fillRect(cx - noteW / 2, L.lineY - 3, noteW, 6);
          return;
        }
        const r = noteW * (0.5 + p * 0.5);
        ctx.strokeStyle = `rgba(255,255,255,${0.85 * (1 - p)})`;
        ctx.lineWidth = f.kind === 'perfect' ? 3 : 2;
        ctx.beginPath();
        ctx.arc(cx, L.lineY, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // 判定文字
      const since = t - st.lastJudgeAt;
      if (st.lastJudge && since < 0.5) {
        const a = 1 - since / 0.5;
        ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`;
        ctx.font = `600 ${Math.round(L.H * 0.05)}px -apple-system, "PingFang SC", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(st.lastJudge, L.W / 2, L.H * 0.3);
      }
    }

    function tick(now) {
      if (!st.running) return;
      const t = (now - st.t0) / 1000;

      // 鼓点
      while (st.nextBeat < st.beats.length && st.beats[st.nextBeat] <= t) {
        kickSound();
        st.nextBeat += 1;
      }

      // 漏判
      st.notes.forEach((n) => {
        if (!n.done && t - n.t > MISS_AFTER) {
          n.done = true;
          missNote();
        }
      });

      for (let i = st.fx.length - 1; i >= 0; i--) {
        st.fx[i].life -= 1 / 60;
        if (st.fx[i].life <= 0) st.fx.splice(i, 1);
      }

      elProg.textContent = String(Math.min(100, Math.round((t / st.total) * 100)));
      draw(t);

      if (t >= st.total) {
        finish();
        return;
      }
      st.raf = requestAnimationFrame(tick);
    }

    /* ---- 流程 ---- */
    function start() {
      ensureAudio();
      layout();
      const d = DIFF[st.diff] || DIFF.easy;
      const chart = makeChart(d);
      st.notes = chart.notes;
      st.beats = chart.beats;
      st.total = chart.total;
      st.nextBeat = 0;
      st.score = 0;
      st.combo = 0;
      st.maxCombo = 0;
      st.perfect = 0;
      st.good = 0;
      st.miss = 0;
      st.fx = [];
      st.lastJudge = '';
      st.t0 = performance.now();
      st.running = true;
      panel.hidden = true;
      btnQuit.hidden = false;
      tip.textContent = '左手 D、F，右手 J、K——和数字区换边是同一个道理：把常用的键放在顺手的那一侧。';
      document.documentElement.classList.add('is-playing');
      syncHud();
      st.raf = requestAnimationFrame(tick);
    }

    function finish() {
      st.running = false;
      cancelAnimationFrame(st.raf);
      document.documentElement.classList.remove('is-playing');
      const total = st.perfect + st.good + st.miss;
      const acc = total ? Math.round(((st.perfect + st.good * 0.5) / total) * 100) : 0;
      panelK.textContent = '演奏结束';
      panelT.textContent = `${st.score} 分`;
      panelD.innerHTML =
        `PERFECT <b>${st.perfect}</b> · GOOD <b>${st.good}</b> · MISS <b>${st.miss}</b>` +
        `<br>准确率 <b>${acc}%</b>，最高连击 <b>${st.maxCombo}</b>。换一档速度再试一次。`;
      btnStart.textContent = '再来一局';
      panel.hidden = false;
      btnQuit.hidden = true;
      draw(st.total);
    }

    function stop() {
      st.running = false;
      cancelAnimationFrame(st.raf);
      document.documentElement.classList.remove('is-playing');
      panelK.textContent = '键位节拍';
      panelT.textContent = '选一个速度。';
      panelD.textContent = '音符落下时按对应的键。越靠近判定线越准，PERFECT 得分最高。';
      btnStart.textContent = '开始';
      panel.hidden = false;
      btnQuit.hidden = true;
      draw(0);
    }

    /* ---- 输入 ---- */
    document.addEventListener('keydown', (e) => {
      if (!st.running) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.isComposing || e.key === 'Process') {
        tip.textContent = '检测到输入法开启——请切到英文输入，否则按键识别不到。';
        return;
      }
      if (e.key === 'Escape') {
        stop();
        return;
      }
      const lane = KEYS.indexOf(e.key.toLowerCase());
      if (lane === -1) return;
      e.preventDefault();
      judge(lane);
      flashPad(lane);
    });

    function flashPad(lane) {
      const b = padKeys[lane];
      if (!b) return;
      b.classList.add('is-hit');
      setTimeout(() => b.classList.remove('is-hit'), 110);
    }

    padKeys.forEach((b) => {
      b.addEventListener('click', () => {
        ensureAudio();
        judge(Number(b.dataset.rLane));
        b.classList.add('is-hit');
        setTimeout(() => b.classList.remove('is-hit'), 120);
      });
    });

    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (isTouch && padEl) padEl.hidden = false;
    stage.addEventListener('touchstart', () => {
      if (padEl) padEl.hidden = false;
    }, { once: true, passive: true });

    diffBtns.forEach((b) => {
      b.addEventListener('click', () => {
        st.diff = b.dataset.rPick;
        store.set('rhythm-diff', st.diff);
        diffBtns.forEach((x) => x.classList.toggle('is-on', x === b));
      });
      b.classList.toggle('is-on', b.dataset.rPick === st.diff);
    });

    if (btnStart) btnStart.addEventListener('click', start);
    if (btnQuit) btnQuit.addEventListener('click', stop);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && st.running) stop();
    });

    let rAF = 0;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(rAF);
      rAF = requestAnimationFrame(() => {
        layout();
        if (!st.running) draw(0);
      });
    });

    layout();
    syncHud();
    draw(0);

    window.__alRhythm = {
      state: () => ({
        running: st.running, diff: st.diff, score: st.score, combo: st.combo,
        perfect: st.perfect, good: st.good, miss: st.miss, total: +st.total.toFixed(2),
      }),
      notes: () => st.notes.filter((n) => !n.done).map((n) => ({ t: +n.t.toFixed(3), lane: n.lane })),
      judge,
    };
  }

  /* ---------- 11 通知条 / UTM ---------- */
  // UTM 解析：站外进来的链接带 utm_source / utm_medium / utm_campaign
  const params = new URLSearchParams(location.search);
  const utm = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach((k) => {
    const v = params.get(k);
    if (v) utm[k] = v.slice(0, 60);
  });
  if (Object.keys(utm).length) {
    window.__alUTM = utm;
    store.set('utm', utm);
  } else {
    window.__alUTM = store.get('utm', {});
  }

  const notice = $('[data-notice]');
  if (notice && !store.get('notice-ok', false)) {
    setTimeout(() => { notice.hidden = false; }, 1600);
  }
  const noticeOk = $('[data-notice-ok]');
  if (noticeOk && notice) {
    noticeOk.addEventListener('click', () => {
      notice.hidden = true;
      store.set('notice-ok', true);
    });
  }
})();









