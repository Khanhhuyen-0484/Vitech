(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
  }

  const siteHeader = document.querySelector('.site-header');
  const headerNav = siteHeader?.querySelector('.nav');
  const siteMenu = document.getElementById('site-menu');
  let lastHeaderWidth = 0;

  function syncNavbarLayout() {
    if (!siteHeader || !headerNav || !siteMenu) return;
    const wasOpen = !siteHeader.classList.contains('is-wide') && siteMenu.matches(':popover-open');
    siteHeader.classList.add('is-measuring');
    siteHeader.classList.add('is-wide');
    siteMenu.removeAttribute('popover');
    const fits = headerNav.scrollWidth <= headerNav.clientWidth;
    siteHeader.classList.toggle('is-wide', fits);
    if (fits) {
      siteMenu.removeAttribute('popover');
    } else {
      siteMenu.setAttribute('popover', 'auto');
      if (wasOpen) {
        try { siteMenu.showPopover(); } catch {}
      }
    }
    requestAnimationFrame(() => siteHeader.classList.remove('is-measuring'));
  }

  if (siteHeader && headerNav && siteMenu) {
    syncNavbarLayout();
    lastHeaderWidth = siteHeader.clientWidth;
    if ('ResizeObserver' in window) {
      const navResize = new ResizeObserver(() => {
        const w = siteHeader.clientWidth;
        const isWide = siteHeader.classList.contains('is-wide');
        if (isWide || w > lastHeaderWidth) syncNavbarLayout();
        lastHeaderWidth = w;
      });
      navResize.observe(siteHeader);
      navResize.observe(siteMenu);
    }
  }

  const samePagePath = link => {
    try {
      const url = new URL(link.href, location.href);
      const norm = path => path.replace(/\/index\.html$/i, '/');
      return url.origin === location.origin && norm(url.pathname) === norm(location.pathname);
    } catch {
      return false;
    }
  };
  const homeNavLink = siteHeader?.querySelector('.site-menu a[aria-current="location"]');
  const navigationSections = siteHeader
    ? [...siteHeader.querySelectorAll('.site-menu a[href*="#"], .nav-actions a[href*="#"]')]
        .filter(samePagePath)
        .map(link => ({link, section:document.getElementById(link.hash.slice(1))}))
        .filter(({section}) => section?.matches('section'))
    : [];
  let activeSectionLink = homeNavLink || null;
  let headerFrame;
  function updateSiteHeader() {
    headerFrame = undefined;
    siteHeader?.classList.toggle('is-scrolled', window.scrollY > 40);
    if (!navigationSections.length) return;
    let currentLink = homeNavLink || null;
    const readingLine = Math.min(innerHeight * 0.32, 210);
    for (const {link, section} of navigationSections) {
      if (section.getBoundingClientRect().top > readingLine) break;
      currentLink = link;
    }
    if (currentLink === activeSectionLink) return;
    activeSectionLink?.removeAttribute('aria-current');
    currentLink?.setAttribute('aria-current', 'location');
    activeSectionLink = currentLink;
  }
  function queueHeaderUpdate() {
    if (headerFrame === undefined) headerFrame = requestAnimationFrame(updateSiteHeader);
  }
  updateSiteHeader();
  window.addEventListener('scroll', queueHeaderUpdate, {passive:true});
  window.addEventListener('resize', queueHeaderUpdate);

  const reveal = document.querySelectorAll('[data-reveal]');
  if (reducedMotion || !('IntersectionObserver' in window)) {
    reveal.forEach(element => element.classList.add('in'));
  } else {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      }
    }, {threshold:0.12, rootMargin:'0px 0px -5% 0px'});
    requestAnimationFrame(() => requestAnimationFrame(() => {
      reveal.forEach(element => {
        if ((element.closest('.hero') || element.closest('.product-eco-hero')) && scrollY < innerHeight * 0.25) element.classList.add('in');
        else observer.observe(element);
      });
    }));
  }
  if (!reducedMotion) {
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      const animatedHeroItems = document.querySelectorAll('.subpage-hero .breadcrumb, .subpage-hero .subpage-eyebrow, .subpage-hero h1, .subpage-hero .hero-sub, .subpage-hero .hero-highlights, .subpage-hero .hero-actions');
      animatedHeroItems.forEach(item => {
        item.style.animation = 'none';
        void item.offsetWidth;
        item.style.animation = '';
      });
    });
  }

  const animatedSections = document.querySelectorAll('#gioi-thieu, #dich-vu, #cong-nghe');
  if ('contentVisibility' in document.documentElement.style && 'oncontentvisibilityautostatechange' in document.documentElement) {
    for (const section of animatedSections) {
      section.addEventListener('contentvisibilityautostatechange', event => {
        section.classList.toggle('is-offscreen', event.skipped);
      });
    }
  } else if ('IntersectionObserver' in window) {
    const animObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        entry.target.classList.toggle('is-offscreen', !entry.isIntersecting);
      }
    }, {rootMargin:'200px'});
    for (const section of animatedSections) animObserver.observe(section);
  }

  const spotlightMotion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const cursorGlow = document.querySelector('.cursor-glow');
  const subpageConstellation = document.querySelector('.subpage-constellation');
  const productDetails = [...document.querySelectorAll('.product-detail')];
  let spotlightFrame = null;
  let parallaxFrame = null;
  let pointerX = 0, pointerY = 0, pointerCard = null;
  let parallaxX = 0, parallaxY = 0, parallaxTargetX = 0, parallaxTargetY = 0;

  function stepConstellationParallax() {
    parallaxFrame = null;
    if (!subpageConstellation) return;
    const dx = parallaxTargetX - parallaxX;
    const dy = parallaxTargetY - parallaxY;
    parallaxX += dx * 0.16;
    parallaxY += dy * 0.16;
    if (Math.abs(dx) < 0.04 && Math.abs(dy) < 0.04) {
      parallaxX = parallaxTargetX;
      parallaxY = parallaxTargetY;
    } else {
      parallaxFrame = requestAnimationFrame(stepConstellationParallax);
    }
    subpageConstellation.style.transform = `translate3d(${parallaxX.toFixed(2)}px, ${parallaxY.toFixed(2)}px, 0)`;
  }

  document.addEventListener('mousemove', event => {
    if (!spotlightMotion.matches) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    pointerCard = event.target.closest('[data-spotlight]');
    if (subpageConstellation) {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      parallaxTargetX = ((0.5 - pointerX / vw) * 2) * 12;
      parallaxTargetY = ((0.5 - pointerY / vh) * 2) * 12;
      if (parallaxFrame === null) parallaxFrame = requestAnimationFrame(stepConstellationParallax);
    }
    if (spotlightFrame !== null) return;
    spotlightFrame = requestAnimationFrame(() => {
      spotlightFrame = null;
      const showGlow = !pointerCard && !productDetails.some(dialog => dialog.open);
      cursorGlow?.classList.toggle('is-active', showGlow);
      if (showGlow && cursorGlow) {
        cursorGlow.style.setProperty('--pointer-x', `${pointerX}px`);
        cursorGlow.style.setProperty('--pointer-y', `${pointerY}px`);
      }
      if (!pointerCard) return;
      const bounds = pointerCard.getBoundingClientRect();
      pointerCard.style.setProperty('--mouse-x', `${pointerX - bounds.left}px`);
      pointerCard.style.setProperty('--mouse-y', `${pointerY - bounds.top}px`);
    });
  }, {passive:true});

  function hideCursorGlow() {
    cursorGlow?.classList.remove('is-active');
    if (spotlightFrame !== null) {
      cancelAnimationFrame(spotlightFrame);
      spotlightFrame = null;
    }
    if (subpageConstellation) {
      parallaxTargetX = 0;
      parallaxTargetY = 0;
      if (!spotlightMotion.matches) {
        if (parallaxFrame !== null) {
          cancelAnimationFrame(parallaxFrame);
          parallaxFrame = null;
        }
        parallaxX = 0;
        parallaxY = 0;
        subpageConstellation.style.transform = '';
      } else if (parallaxFrame === null && (parallaxX !== 0 || parallaxY !== 0)) {
        parallaxFrame = requestAnimationFrame(stepConstellationParallax);
      }
    }
  }
  document.documentElement.addEventListener('mouseleave', hideCursorGlow);
  window.addEventListener('blur', hideCursorGlow);
  spotlightMotion.addEventListener('change', hideCursorGlow);

  const technologyPipeline = document.querySelector('.tech-pipeline');
  if (technologyPipeline) {
    const pipelineCards = [...technologyPipeline.querySelectorAll('.tech-card')];
    const pipelineSvg = technologyPipeline.querySelector('.tech-pipeline-svg');
    const pipelineDesktop = matchMedia('(min-width: 1024px)');

    function drawTechnologyPipeline() {
      if (!pipelineDesktop.matches || !pipelineCards.length || !pipelineSvg) return;
      const width = technologyPipeline.clientWidth;
      const height = technologyPipeline.clientHeight;
      const middle = height / 2;
      const radius = parseFloat(getComputedStyle(pipelineCards[0]).borderTopLeftRadius);
      const bend = 6;
      const bounds = pipelineCards.map(card => ({
        left:card.offsetLeft, right:card.offsetLeft + card.offsetWidth
      }));
      const trace = [`M${bounds[0].left - 9} ${middle}`];
      const dotted = [];

      function perimeter(left, right, edge, direction) {
        const corner = edge - direction * radius;
        return `V${corner}Q${left} ${edge} ${left + radius} ${edge}H${right - radius}Q${right} ${edge} ${right} ${corner}`;
      }

      for (const [index, {left, right}] of bounds.entries()) {
        const direction = index % 2 === 0 ? 1 : -1;
        const edge = direction === 1 ? height : 0;
        const connector = middle + direction * bend;
        trace.push(`H${left - bend}Q${left} ${middle} ${left} ${connector}`,
          perimeter(left, right, edge, direction),
          `V${connector}Q${right} ${middle} ${right + bend} ${middle}`);
        dotted.push(`M${left} ${middle}${perimeter(left, right, height - edge, -direction)}V${middle}`);
      }
      trace.push(`H${bounds.at(-1).right + 9}`);
      pipelineSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      pipelineSvg.querySelector('#tech-trace').setAttribute('d', trace.join(' '));
      pipelineSvg.querySelector('.tech-trace-dots').setAttribute('d', dotted.join(' '));
    }
    drawTechnologyPipeline();
    if ('ResizeObserver' in window) new ResizeObserver(drawTechnologyPipeline).observe(technologyPipeline);
    pipelineDesktop.addEventListener('change', drawTechnologyPipeline);
  }

  const productShowcase = document.getElementById('product-showcase');
  if (productShowcase) {
    const ecoHero = document.getElementById('he-sinh-thai-san-pham');
    const ecoStage = document.getElementById('product-eco-stage');
    const ecoNodes = [...document.querySelectorAll('.eco-node[data-product-index]')];
    const switcherDock = document.getElementById('product-switcher');
    const switcherScroller = productShowcase.querySelector('.product-switcher-scroller');
    const switcherTabs = [...productShowcase.querySelectorAll('.switcher-tab[role="tab"]')];
    const stagePanels = [...productShowcase.querySelectorAll('.product-stage-panel[role="tabpanel"]')];
    let activeProductIndex = Math.max(0, switcherTabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true'));

    if (ecoHero && 'IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        for (const entry of entries) ecoHero.classList.toggle('is-offscreen', !entry.isIntersecting);
      }, { rootMargin: '140px' }).observe(ecoHero);
    }

    if (ecoStage && !reducedMotion && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      let ecoRaf = 0;
      let targetX = 0;
      let targetY = 0;
      const applyEcoParallax = () => {
        ecoRaf = 0;
        ecoStage.style.setProperty('--eco-px', targetX.toFixed(3));
        ecoStage.style.setProperty('--eco-py', targetY.toFixed(3));
      };
      ecoStage.addEventListener('pointermove', event => {
        const rect = ecoStage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        targetX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
        targetY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
        if (!ecoRaf) ecoRaf = requestAnimationFrame(applyEcoParallax);
      }, { passive: true });
      ecoStage.addEventListener('pointerleave', () => {
        targetX = 0;
        targetY = 0;
        if (!ecoRaf) ecoRaf = requestAnimationFrame(applyEcoParallax);
      }, { passive: true });
    }

    function keepTabVisible(tab) {
      if (!tab || !switcherScroller || switcherScroller.scrollWidth <= switcherScroller.clientWidth) return;
      const tabRect = tab.getBoundingClientRect();
      const scrollerRect = switcherScroller.getBoundingClientRect();
      if (tabRect.left < scrollerRect.left + 12 || tabRect.right > scrollerRect.right - 12) {
        const targetLeft = tab.offsetLeft - (switcherScroller.clientWidth - tab.offsetWidth) * 0.5;
        switcherScroller.scrollTo({ left: Math.max(0, targetLeft), behavior: reducedMotion ? 'auto' : 'smooth' });
      }
    }

    function selectProduct(index, { focusTab = false, scrollTarget = false, updateHash = false, animate = true } = {}) {
      if (!switcherTabs.length) return;
      const targetIndex = ((index % switcherTabs.length) + switcherTabs.length) % switcherTabs.length;
      const changed = targetIndex !== activeProductIndex;
      activeProductIndex = targetIndex;

      switcherTabs.forEach((tab, i) => {
        const selected = i === targetIndex;
        tab.setAttribute('aria-selected', selected ? 'true' : 'false');
        tab.setAttribute('tabindex', selected ? '0' : '-1');
      });

      ecoNodes.forEach(node => {
        const nodeIndex = Number(node.dataset.productIndex);
        node.classList.toggle('is-selected', nodeIndex === targetIndex);
      });

      stagePanels.forEach((panel, i) => {
        if (i === targetIndex) {
          panel.removeAttribute('hidden');
          if (animate && changed && !reducedMotion) {
            panel.classList.remove('is-entering');
            void panel.offsetWidth;
            panel.classList.add('is-entering');
          }
        } else {
          panel.classList.remove('is-entering');
          panel.setAttribute('hidden', 'until-found');
        }
      });

      keepTabVisible(switcherTabs[targetIndex]);
      if (focusTab) switcherTabs[targetIndex]?.focus({ preventScroll: true });

      if (updateHash) {
        const slug = switcherTabs[targetIndex]?.dataset.product;
        if (slug && location.hash !== `#${slug}`) history.replaceState(null, '', `#${slug}`);
      }

      if (scrollTarget && switcherDock) {
        switcherDock.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      }
    }

    const ecoExploreBtn = document.querySelector('.eco-explore-btn');
    ecoExploreBtn?.addEventListener('click', event => {
      event.preventDefault();
      selectProduct(activeProductIndex, { scrollTarget: true, animate: false });
    });

    ecoNodes.forEach(node => {
      node.addEventListener('click', () => {
        const idx = Number(node.dataset.productIndex);
        if (!Number.isNaN(idx)) selectProduct(idx, { scrollTarget: true, updateHash: true });
      });
    });

    switcherTabs.forEach((tab, index) => {
      tab.addEventListener('click', () => {
        selectProduct(index, { updateHash: true });
      });
      tab.addEventListener('keydown', event => {
        const last = switcherTabs.length - 1;
        let next = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = last;
        if (next === null) return;
        event.preventDefault();
        selectProduct(next, { focusTab: true, updateHash: true });
      });
    });

    stagePanels.forEach((panel, index) => {
      panel.addEventListener('beforematch', () => selectProduct(index, { animate: false }));
    });

    const resolveHashIndex = hash => {
      const normalized = hash === 'kho-website' ? 'vitech-theme' : hash;
      return switcherTabs.findIndex(tab => tab.dataset.product === normalized);
    };

    const syncFromHash = (scroll = false) => {
      const hash = location.hash.slice(1);
      if (!hash) return false;
      const idx = resolveHashIndex(hash);
      if (idx === -1) return false;
      selectProduct(idx, { scrollTarget: scroll, animate: false });
      return true;
    };

    syncFromHash(true);
    window.addEventListener('hashchange', () => syncFromHash(true));
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || !samePagePath(link)) return;
      const idx = resolveHashIndex(link.hash.slice(1));
      if (idx === -1) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      selectProduct(idx, { scrollTarget: true });
    });
  }

  function syncProductDetail() {
    const target = productDetails.find(dialog => location.hash === '#' + dialog.id);
    for (const dialog of productDetails) {
      if (dialog.open && dialog !== target) dialog.close();
    }
    if (target && !target.open) {
      hideCursorGlow();
      target.showModal();
    }
  }
  for (const dialog of productDetails) {
    dialog.addEventListener('close', () => {
      if (location.hash !== '#' + dialog.id) return;
      if (history.state?.productDetail === dialog.id) history.back();
      else history.replaceState(null, '', '#san-pham');
    });
  }
  if (productDetails.some(dialog => location.hash === '#' + dialog.id)) {
    document.getElementById('san-pham')?.scrollIntoView({behavior:'instant'});
    syncProductDetail();
  }
  window.addEventListener('hashchange', syncProductDetail);

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href*="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!samePagePath(link)) return;
    const anchor = link.hash;
    const destination = document.getElementById(anchor.slice(1));
    if (destination?.matches('.product-detail')) {
      event.preventDefault();
      if (location.hash !== anchor) history.pushState({productDetail:destination.id}, '', anchor);
      syncProductDetail();
      return;
    }
    if (!destination) return;
    event.preventDefault();
    if (location.hash !== anchor) history.pushState(null, '', anchor);
    if (siteMenu && !siteHeader?.classList.contains('is-wide') && siteMenu.matches(':popover-open')) {
      try { siteMenu.hidePopover(); } catch {}
    }
    const behavior = reducedMotion ? 'auto' : 'smooth';
    if (anchor === '#top') window.scrollTo({top:0, behavior});
    else destination.scrollIntoView({behavior});
  });

  const contactForm = document.querySelector('.contact-form');
  if (contactForm) {
    const topicSelect = contactForm.querySelector('#contact-topic');
    if (topicSelect) {
      const preset = new URLSearchParams(location.search).get('quan-tam');
      if (preset && [...topicSelect.options].some(opt => opt.value === preset)) {
        topicSelect.value = preset;
      }
    }

    const validatedFields = [...contactForm.querySelectorAll('input[required], textarea[required]')];
    const formStatus = contactForm.querySelector('.form-status');
    const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports?.('selector(:user-invalid)');
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);
    let announceTimer;
    let announcedField;

    const getErrorId = field => field.dataset.error || (field.id ? `${field.id}-error` : '');
    const linkError = (field, shown) => {
      const errorId = getErrorId(field);
      if (!errorId) return;
      const ids = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) field.setAttribute('aria-describedby', ids.join(' '));
      else field.removeAttribute('aria-describedby');
    };
    const announceFieldError = (field, message) => {
      if (!message) return;
      const label = field.labels?.[0]?.textContent?.replace(/\*/g, '').trim() || '';
      clearTimeout(announceTimer);
      announcer.textContent = '';
      announcedField = field;
      announceTimer = setTimeout(() => {
        announcer.textContent = label ? `${label}: ${message}` : message;
      }, 500);
    };
    const validateField = (field, announce = false) => {
      const errorId = getErrorId(field);
      const errorEl = errorId ? document.getElementById(errorId) : null;
      const valid = field.validity.valid;
      if (!supportsUserInvalid) field.classList.toggle('user-invalid-fallback', !valid);
      field.setAttribute('aria-invalid', valid ? 'false' : 'true');
      linkError(field, !valid);
      const message = valid ? '' : field.validationMessage;
      if (errorEl) errorEl.textContent = message;
      if (valid && announcedField === field) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
      } else if (!valid && announce) {
        announceFieldError(field, message);
      }
      return valid;
    };

    for (const field of validatedFields) {
      let dirty = false;
      field.setAttribute('aria-invalid', 'false');
      linkError(field, false);
      field.addEventListener('input', () => {
        dirty = true;
        if (field.getAttribute('aria-invalid') === 'true') validateField(field, false);
      });
      field.addEventListener('blur', () => {
        if (dirty) validateField(field, true);
      });
    }

    contactForm.addEventListener('submit', event => {
      event.preventDefault();
      let firstInvalid = null;
      for (const field of validatedFields) {
        if (!field.checkValidity() && !firstInvalid) firstInvalid = field;
        validateField(field, false);
      }
      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }
      const fields = new FormData(contactForm);
      const topic = fields.get('topic')?.toString().trim();
      const bodyLines = [
        `Họ và tên: ${fields.get('fullName').trim()}`,
        `Số điện thoại: ${fields.get('phone').trim()}`,
        `Địa chỉ email: ${fields.get('email').trim()}`
      ];
      if (topic) bodyLines.push(`Lĩnh vực quan tâm: ${topic}`);
      bodyLines.push('', 'Lời nhắn:', fields.get('message').trim());
      const subject = encodeURIComponent('Đăng ký tư vấn Vitech Digital');
      if (formStatus) {
        formStatus.textContent = 'Đang mở ứng dụng email với thông tin tư vấn của bạn.';
        formStatus.hidden = false;
      }
      location.href = `${contactForm.action}?subject=${subject}&body=${encodeURIComponent(bodyLines.join('\r\n'))}`;
    });
  }
})();
