/* ==============================
   CWC Sales Notification
   Shows one "recent purchase" pop at a time, from a shuffled
   buyer list, forever (no limit per visit). Close (X) hides only
   the current card; the next one still comes after the usual gap.
   Lifts above the sticky Add to Cart bar when that bar is showing.
   ============================== */
(function () {
  'use strict';

  var FADE_MS = 350;
  var instances = {};

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function formatAgo(sec) {
    if (sec < 60) return sec + 's ago';
    return Math.floor(sec / 60) + 'm ago';
  }

  /* Keep the popup above the sticky Add to Cart bar (if it is showing). */
  function watchStickyBar(sectionEl) {
    var bars = document.querySelectorAll('.cwc-sticky-atc');
    if (!bars.length) return function () {};

    function update() {
      var lift = 0;
      bars.forEach(function (bar) {
        if (bar.classList.contains('is-visible')) {
          lift = Math.max(lift, bar.getBoundingClientRect().height);
        }
      });
      sectionEl.style.setProperty('--cwc-sn-lift', lift + 'px');
    }

    var observer = new MutationObserver(update);
    bars.forEach(function (bar) {
      observer.observe(bar, { attributes: true, attributeFilter: ['class'] });
    });
    window.addEventListener('resize', update);
    update();

    return function () {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }

  function initSection(sectionEl) {
    if (!sectionEl) return;

    var sectionId = sectionEl.dataset.sectionId;
    if (instances[sectionId]) instances[sectionId].destroy();

    var card = sectionEl.querySelector('.cwc_sales-notification__card');
    var dataEl = sectionEl.querySelector('.cwc_sales-notification__data');
    var nameEl = sectionEl.querySelector('.cwc_sales-notification__name');
    var placeEl = sectionEl.querySelector('.cwc_sales-notification__place');
    var agoEl = sectionEl.querySelector('.cwc_sales-notification__ago');
    var closeBtn = sectionEl.querySelector('.cwc_sales-notification__close');
    if (!card || !dataEl || !nameEl || !placeEl || !agoEl) return;

    var list;
    try {
      list = JSON.parse(dataEl.textContent);
    } catch (e) {
      return;
    }
    if (!Array.isArray(list)) return;
    list = shuffle(
      list.filter(function (b) {
        return b && b.name;
      })
    );
    if (!list.length) return;

    var isEditor = !!(window.Shopify && window.Shopify.designMode);

    var firstDelay = (Number(sectionEl.dataset.firstDelay) || 4) * 1000;
    var gapMin = (Number(sectionEl.dataset.interval) || 10) * 1000;
    var gapMax = (Number(sectionEl.dataset.intervalMax) || 15) * 1000;
    if (gapMax < gapMin) gapMax = gapMin;
    var display = (Number(sectionEl.dataset.display) || 6) * 1000;
    var minSec = Number(sectionEl.dataset.minSec) || 45;
    var maxSec = (Number(sectionEl.dataset.maxMin) || 20) * 60;
    if (maxSec < minSec) maxSec = minSec;

    var index = 0;
    var showTimer = null;
    var hideTimer = null;
    var stopWatching = watchStickyBar(sectionEl);

    /* Next buyer. Reshuffles after going through the whole list. */
    function nextBuyer() {
      if (index >= list.length) {
        shuffle(list);
        index = 0;
      }
      return list[index++];
    }

    function fill(b) {
      var place = [b.city, b.state].filter(Boolean).join(', ');
      nameEl.textContent = b.name;
      placeEl.textContent = place ? 'from ' + place : '';
      agoEl.textContent = formatAgo(Math.round(randomBetween(minSec, maxSec)));
    }

    function reveal() {
      card.hidden = false;
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          card.classList.add('cwc_sales-notification__card--visible');
        });
      });
    }

    function conceal() {
      card.classList.remove('cwc_sales-notification__card--visible');
      setTimeout(function () {
        if (!card.classList.contains('cwc_sales-notification__card--visible')) {
          card.hidden = true;
        }
      }, FADE_MS);
    }

    function scheduleNext() {
      clearTimeout(showTimer);
      showTimer = setTimeout(show, randomBetween(gapMin, gapMax) + FADE_MS);
    }

    function show() {
      fill(nextBuyer());
      reveal();
      hideTimer = setTimeout(hide, display);
    }

    function hide() {
      conceal();
      scheduleNext();
    }

    /* X closes only this card. The next one still comes after the gap. */
    function onClose() {
      clearTimeout(hideTimer);
      if (isEditor) {
        conceal();
        return;
      }
      hide();
    }

    /* Product pill: no link. Scrolls up to the Add to Cart button. */
    var productBtn = sectionEl.querySelector('.cwc_sales-notification__product');
    function onProductClick() {
      var target =
        document.getElementById('CWC_add-to-cart') ||
        document.querySelector('[data-static-atc]');
      if (!target) return;
      var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    }

    if (closeBtn) closeBtn.addEventListener('click', onClose);
    if (productBtn) productBtn.addEventListener('click', onProductClick);

    instances[sectionId] = {
      destroy: function () {
        clearTimeout(showTimer);
        clearTimeout(hideTimer);
        stopWatching();
        if (closeBtn) closeBtn.removeEventListener('click', onClose);
        if (productBtn) productBtn.removeEventListener('click', onProductClick);
        delete instances[sectionId];
      },
      /* Theme editor: keep a pop on screen while the section is selected. */
      pin: function () {
        clearTimeout(showTimer);
        clearTimeout(hideTimer);
        fill(nextBuyer());
        reveal();
      },
      unpin: function () {
        conceal();
      },
    };

    /* In the theme editor, pops only show while the section is selected. */
    if (isEditor) return;

    showTimer = setTimeout(show, firstDelay);
  }

  function initAllSections() {
    document.querySelectorAll('.cwc_sales-notification').forEach(initSection);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllSections);
  } else {
    initAllSections();
  }

  /* Theme Editor support */
  document.addEventListener('shopify:section:load', function (event) {
    var section = event.target.querySelector('.cwc_sales-notification');
    if (section) initSection(section);
  });

  document.addEventListener('shopify:section:unload', function (event) {
    var section = event.target.querySelector('.cwc_sales-notification');
    if (section && instances[section.dataset.sectionId]) {
      instances[section.dataset.sectionId].destroy();
    }
  });

  document.addEventListener('shopify:section:select', function (event) {
    var section = event.target.querySelector('.cwc_sales-notification');
    if (section && instances[section.dataset.sectionId]) {
      instances[section.dataset.sectionId].pin();
    }
  });

  document.addEventListener('shopify:section:deselect', function (event) {
    var section = event.target.querySelector('.cwc_sales-notification');
    if (section && instances[section.dataset.sectionId]) {
      instances[section.dataset.sectionId].unpin();
    }
  });
})();
