(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const siteHeader = document.querySelector('.site-header');
  const navigationSections = [...siteHeader.querySelectorAll('a[href^="#"]')]
    .map(link => ({link, section:document.getElementById(link.hash.slice(1))}))
    .filter(({section}) => section?.matches('section'));
  let activeSectionLink;
  let headerFrame;
  function updateSiteHeader() {
    headerFrame = undefined;
    siteHeader.classList.toggle('is-scrolled', window.scrollY > 40);
    let currentLink;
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
        if (element.closest('.hero') && scrollY < innerHeight * 0.25) element.classList.add('in');
        else observer.observe(element);
      });
    }));
  }

  const spotlightMotion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const cursorGlow = document.querySelector('.cursor-glow');
  let spotlightFrame = null;
  let spotlightPointer;
  document.addEventListener('mousemove', event => {
    if (!spotlightMotion.matches) return;
    const card = event.target.closest('[data-spotlight]');
    spotlightPointer = {card, x:event.clientX, y:event.clientY};
    if (spotlightFrame !== null) return;
    spotlightFrame = requestAnimationFrame(() => {
      spotlightFrame = null;
      const {card, x, y} = spotlightPointer;
      cursorGlow.style.setProperty('--pointer-x', `${x}px`);
      cursorGlow.style.setProperty('--pointer-y', `${y}px`);
      cursorGlow.classList.add('is-active');
      if (!card) return;
      const bounds = card.getBoundingClientRect();
      card.style.setProperty('--mouse-x', `${x - bounds.left}px`);
      card.style.setProperty('--mouse-y', `${y - bounds.top}px`);
    });
  }, {passive:true});

  function hideCursorGlow() {
    cursorGlow.classList.remove('is-active');
    if (spotlightFrame !== null) {
      cancelAnimationFrame(spotlightFrame);
      spotlightFrame = null;
    }
  }
  document.documentElement.addEventListener('mouseleave', hideCursorGlow);
  window.addEventListener('blur', hideCursorGlow);
  spotlightMotion.addEventListener('change', hideCursorGlow);

  const technologyPipeline = document.querySelector('.tech-pipeline');
  const pipelineCards = [...technologyPipeline.querySelectorAll('.tech-card')];
  const pipelineSvg = technologyPipeline.querySelector('.tech-pipeline-svg');
  const pipelineDesktop = matchMedia('(min-width: 1024px)');

  function drawTechnologyPipeline() {
    if (!pipelineDesktop.matches) return;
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
  new ResizeObserver(drawTechnologyPipeline).observe(technologyPipeline);
  pipelineDesktop.addEventListener('change', drawTechnologyPipeline);

  const productDetails = [...document.querySelectorAll('.product-detail')];
  function syncProductDetail() {
    const target = productDetails.find(dialog => location.hash === '#' + dialog.id);
    for (const dialog of productDetails) {
      if (dialog.open && dialog !== target) dialog.close();
    }
    if (target && !target.open) target.showModal();
  }
  for (const dialog of productDetails) {
    dialog.addEventListener('close', () => {
      if (location.hash !== '#' + dialog.id) return;
      if (history.state?.productDetail === dialog.id) history.back();
      else history.replaceState(null, '', '#san-pham');
    });
  }
  if (productDetails.some(dialog => location.hash === '#' + dialog.id)) {
    document.getElementById('san-pham').scrollIntoView({behavior:'instant'});
    syncProductDetail();
  }
  window.addEventListener('hashchange', syncProductDetail);

  let lenis;
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = link.getAttribute('href');
    const destination = document.getElementById(anchor.slice(1));
    if (destination?.matches('.product-detail')) {
      event.preventDefault();
      if (location.hash !== anchor) history.pushState({productDetail:destination.id}, '', anchor);
      syncProductDetail();
      return;
    }
    if (!lenis || !destination) return;
    event.preventDefault();
    if (location.hash !== anchor) history.pushState(null, '', anchor);
    const scrollMargin = parseFloat(getComputedStyle(destination).scrollMarginTop) || 0;
    const destinationY = destination.getBoundingClientRect().top + window.scrollY - scrollMargin;
    lenis.scrollTo(anchor === '#top' ? 0 : destinationY);
  });

  const contactForm = document.querySelector('.contact-form');
  contactForm.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(contactForm);
    const body = [
      `Họ và tên: ${fields.get('fullName').trim()}`,
      `Số điện thoại: ${fields.get('phone').trim()}`,
      `Địa chỉ email: ${fields.get('email').trim()}`,
      '',
      'Lời nhắn:',
      fields.get('message').trim()
    ].join('\r\n');
    const subject = encodeURIComponent('Đăng ký tư vấn Vitech Digital');
    location.href = `${contactForm.action}?subject=${subject}&body=${encodeURIComponent(body)}`;
  });

  if (!reducedMotion) {
    import('https://unpkg.com/lenis@1.3.23/dist/lenis.mjs').then(({default:Lenis}) => {
      lenis = new Lenis({duration:1.15, smoothWheel:true, touchMultiplier:1.5});
      function animateScroll(now) {
        lenis.raf(now);
        requestAnimationFrame(animateScroll);
      }
      requestAnimationFrame(animateScroll);
    }).catch(error => console.warn('Vitech Digital: đang sử dụng cuộn mặc định.', error));
  }


})();
