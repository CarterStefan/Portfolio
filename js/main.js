/* ==========================================================================
   STEFAN CARTER - PORTFOLIO INTERACTIONS
   1. Scroll-reveal via IntersectionObserver (respects reduced motion)
   2. Footer: current year
   3. Contact form: fetch submit with an inline status message
   4. Self-scrolling captures: a real pause control, not hover-only
   5. Engraved prints: project thumbnails and the portrait
   6. The pointer: a disc of ink that takes a page's colour over links
   ========================================================================== */
(function () {
  "use strict";

  /* --- 1. Scroll-reveal ---------------------------------------------------- */
  var reveals = document.querySelectorAll(".reveal");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!reduceMotion && "IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    reveals.forEach(function (el) { observer.observe(el); });
  } else {
    // No observer support or reduced motion: show everything immediately
    reveals.forEach(function (el) { el.classList.add("is-visible"); });
  }

  /* --- 2. Footer year ------------------------------------------------------ */
  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* The project stack on Work and Web sticks its rows just under the nav
     (styles.css, "Project stack"), so it needs the nav's real height, which
     changes with the width. Without JS the stack falls back to --nav-h. */
  var stackNav = document.querySelector(".cert-nav");
  var stack = document.getElementById("projectGrid");
  if (stackNav && stack && "ResizeObserver" in window) {
    new ResizeObserver(function () {
      stack.style.setProperty("--stack-top", stackNav.offsetHeight + "px");
    }).observe(stackNav);
  }

  /* --- 3. Contact form ------------------------------------------------------
     Progressive enhancement over the plain POST: without JS the form still
     submits to Formspree and Formspree's own confirmation page is shown.
     With JS, the submit is intercepted so the visitor never leaves the sheet,
     and #cf-status (role="status", aria-live="polite") reports the outcome to
     everyone, not just sighted users watching the button. */
  var form = document.getElementById("contactForm");
  var status = document.getElementById("cf-status");

  if (form && status && window.fetch) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = form.querySelector("button[type=submit]");
      status.textContent = "Sending.";
      btn.disabled = true;

      fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" }
      })
        .then(function (res) {
          if (!res.ok) throw new Error(String(res.status));
          form.reset();
          status.textContent = "Sent. I will come back to you shortly.";
        })
        .catch(function () {
          status.textContent =
            "That did not send. Email carter_stefan@outlook.com instead.";
        })
        .then(function () { btn.disabled = false; });
    });
  }

  /* --- 4. Pause control for self-scrolling captures --------------------------
     .shot-scroll's glide only runs once html.js is present (see styles.css),
     so a no-JS visitor gets a static image and never needs this control. With
     JS, the animation is gated on .is-paused rather than :hover, since hover
     is not a pause mechanism a touch or keyboard visitor can reach - WCAG
     2.2.2 asks for exactly this. */
  document.querySelectorAll(".shot-pause").forEach(function (btn) {
    var frame = btn.closest(".shot-scroll");
    if (!frame) return;
    btn.addEventListener("click", function () {
      var paused = frame.classList.toggle("is-paused");
      btn.setAttribute("aria-pressed", String(paused));
      btn.textContent = paused ? "Play" : "Pause";
    });
  });

  /* --- 5. Engraved prints --------------------------------------------------------
     Each project on an index page prints one object as a line engraving, from
     its well's data-object (assets/img/objects), by js/engrave.js, which also
     holds the tunables. The portrait is printed from its own image, read the
     way its own object-fit and object-position crop it, and it leaves its
     white unprinted: the section colour of its cell is the paper.

     The print is drawn at the screen's own pixel density, up to 2x, and is
     redrawn whenever its well changes size. Hovering or focusing a project
     row hides its print and the real image shows through (styles.css,
     section 21). Without script, or if a browser will not let the canvas be
     read back, the images are simply the images.

     The portrait is a pair of glasses, my Wayfarers. Their print leaves the
     lenses empty, and a big round pupil behind each one, drawn solid on the
     canvas, follows the pointer about the page and now and then blinks.
     Without a fine pointer, or with reduced motion, the pupils hold still in
     the middle of the lenses. */
  var Engrave = window.Engrave;
  var ASSEMBLE_MS = 650;       /* one length of line's pull into place */
  var ASSEMBLE_STAGGER = 250;  /* the spread of start times across the lines */
  var LOOK_REACH = 360;        /* CSS px from a lens at which its pupil is half way to the rim */
  var LOOK_EASE = 0.14;        /* share of the remaining way made in each 60th of a second */
  var BLINK_MS = 170;          /* one blink, closed and open again */

  /* The glasses in their own units (assets/img/stefan/glasses.svg, drawn
     1000 by 350 inside a margin): the inside of the left lens as the SVG
     draws it, the right being its mirror, the middle of each lens, and the pupil's radius. The page's
     image has its pupils drawn in for a page without script; the print
     paints them out. */
  var GLASSES_W = 1000;
  var VIEW_X = -40;            /* where the SVG's viewBox starts: a margin round the */
  var VIEW_Y = -30;            /* frame, so its print is never cut at the canvas edge */
  var LENS_PATH = "M120,30 C200,26 290,26 345,32 C385,38 408,56 411,92 " +
    "C414,150 400,220 370,262 C340,302 290,318 220,318 C160,318 120,306 100,280 " +
    "C70,240 58,180 60,110 C62,60 80,34 120,30 Z";
  var LENSES = [
    { cx: 236, cy: 174, rx: 176, ry: 145 },
    { cx: 764, cy: 174, rx: 176, ry: 145 }
  ];
  var PUPIL = 68;

  /* Have a print cut, framed exactly as the image itself would be framed,
     and hand it to done. Nothing is drawn here (see drawPrint). Calls done
     with null if the image cannot be read; does not call it at all until the
     image has a size. */
  var layoutPrint = function (img, canvas, inkOnly, isObject, done) {
    var well = canvas.parentNode;
    var w = well.clientWidth;
    var h = well.clientHeight;
    var iw = img.naturalWidth;
    var ih = img.naturalHeight;
    if (!w || !h || !iw || !ih) return;

    // Cover or contain, from its object-position.
    var style = getComputedStyle(img);
    var focus = style.objectPosition.split(" ").map(function (v) {
      return /%$/.test(v) ? parseFloat(v) / 100 : 0.5;
    });
    var scale = (style.objectFit === "contain" ? Math.min : Math.max)(w / iw, h / ih);
    var imgX = (w - iw * scale) * focus[0];
    var imgY = (h - ih * scale) * focus[1];
    // A project's object is not the image in the page, and sits centred.
    if (isObject) {
      var spot = Engrave.place(img, w, h);
      scale = spot.w / iw;
      imgX = spot.x;
      imgY = spot.y;
    }

    var dpr = Math.min(window.devicePixelRatio || 1, Engrave.config.maxDPR);
    Engrave.print(function (ctx) {
      ctx.drawImage(img, imgX, imgY, iw * scale, ih * scale);
      // The glasses print with empty lenses: the canvas draws the pupils.
      if (inkOnly) {
        ctx.fillStyle = "#fff";
        LENSES.forEach(function (lens) {
          ctx.beginPath();
          ctx.arc(imgX + (lens.cx - VIEW_X) * scale, imgY + (lens.cy - VIEW_Y) * scale, (PUPIL + 4) * scale, 0, 2 * Math.PI);
          ctx.fill();
        });
      }
    }, w, h, {
      pr: dpr,
      relief: isObject,
      spacing: inkOnly && FINE ? FINE_SPACING : 0,
      fine: inkOnly && FINE ? FINE_WEIGHT : 0,
      reverse: inkOnly || isObject ? false : "auto"
    }, function (p) {
      if (!p) {
        done(null);
        return;
      }
      p.canvas = canvas;
      p.pw = Math.round(w * dpr);
      p.ph = Math.round(h * dpr);
      p.colours = p.reversed ?
        { ink: Engrave.config.paper, ground: Engrave.config.ink } :
        { ink: Engrave.config.ink, ground: inkOnly ? null : Engrave.config.paper };
      // Where the picture itself lies in the well, in CSS px.
      p.imgX = imgX;
      p.imgY = imgY;
      p.imgScale = scale;
      // Where the glasses' own units start, for the pupils.
      p.gx = imgX - VIEW_X * scale;
      p.gy = imgY - VIEW_Y * scale;
      p.shown = false;
      p.flying = false;
      done(p);
    });
  };

  /* The portrait is engraved in fine line: hairlines that match the grid's
     1px rules, closer together, with no solid shadows. */
  var FINE = true;
  var FINE_SPACING = 2.6;      /* CSS px between lines */
  var FINE_WEIGHT = 1.1;       /* CSS px, the heaviest line */

  /* Halftone. A project prints its real image,
     the capture or its placeholder, as a screen of round dots instead of
     an engraved object. The screen sits at 45 degrees like a printed one,
     each dot's area is its cell's share of ink, and dark tones grow the
     dots until they run together. A mostly dark capture prints paper dots
     on ink, so its flat areas stay clean ground. HALFTONE_FUZZ softens
     every dot's edge a little, like ink taken up by the paper. Set
     HALFTONE false to engrave each project's object instead. */
  var HALFTONE = true;
  var HALFTONE_PITCH = 3;      /* CSS px from one dot to the next */
  var HALFTONE_ANGLE = 45;     /* degrees the screen is turned */
  var HALFTONE_FUZZ = 0.2;     /* CSS px of blur on each dot's edge */
  var HALFTONE_GROW = 0.72;    /* a full dot's radius, as a share of the pitch */
  var HALFTONE_SHARPEN = 0.8;  /* how far each dot's tone is pushed from its surroundings */
  var SWELL_STEPS = 6;         /* the dots come up in this many steps */

  var layoutHalftone = function (img, canvas, inkOnly, done) {
    var well = canvas.parentNode;
    var w = well.clientWidth;
    var h = well.clientHeight;
    var iw = img.naturalWidth;
    var ih = img.naturalHeight;
    if (!w || !h || !iw || !ih) return;

    var style = getComputedStyle(img);
    var focus = style.objectPosition.split(" ").map(function (v) {
      return /%$/.test(v) ? parseFloat(v) / 100 : 0.5;
    });
    var scale = (style.objectFit === "contain" ? Math.min : Math.max)(w / iw, h / ih);

    // One sample per CSS pixel, framed as the image itself is framed.
    var sample = document.createElement("canvas");
    sample.width = w;
    sample.height = h;
    var sctx = sample.getContext("2d", { willReadFrequently: true });
    sctx.fillStyle = "#fff";
    sctx.fillRect(0, 0, w, h);
    sctx.drawImage(img, (w - iw * scale) * focus[0], (h - ih * scale) * focus[1], iw * scale, ih * scale);
    var px;
    try {
      px = sctx.getImageData(0, 0, w, h).data;
    } catch (e) {
      done(null);
      return;
    }

    // A summed area table of lightness, so any box averages in four reads.
    var W1 = w + 1;
    var sat = new Float64Array(W1 * (h + 1));
    var mean = 0;
    for (var y = 0; y < h; y++) {
      var row = 0;
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        var l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
        row += l;
        mean += l;
        sat[(y + 1) * W1 + x + 1] = sat[y * W1 + x + 1] + row;
      }
    }
    mean /= w * h;
    // The portrait is ink on white and always prints ink on its cell.
    var reversed = !inkOnly && mean < 0.5;
    var boxLight = function (cx, cy, half) {
      var x0 = Math.max(0, Math.floor(cx - half));
      var y0 = Math.max(0, Math.floor(cy - half));
      var x1 = Math.min(w, Math.ceil(cx + half));
      var y1 = Math.min(h, Math.ceil(cy + half));
      var n = (x1 - x0) * (y1 - y0);
      if (n <= 0) return 1;
      return (sat[y1 * W1 + x1] - sat[y0 * W1 + x1] - sat[y1 * W1 + x0] + sat[y0 * W1 + x0]) / n;
    };

    // Every point of the turned screen that lands on the well.
    var pitch = HALFTONE_PITCH;
    var a = HALFTONE_ANGLE * Math.PI / 180;
    var cos = Math.cos(a);
    var sin = Math.sin(a);
    var cx = w / 2;
    var cy = h / 2;
    var reach = Math.ceil(Math.hypot(w, h) / 2 / pitch) + 1;
    var xs = [];
    var ys = [];
    var tones = [];
    for (var v = -reach; v <= reach; v++) {
      for (var u = -reach; u <= reach; u++) {
        var dx = cx + (u * cos - v * sin) * pitch;
        var dy = cy + (u * sin + v * cos) * pitch;
        if (dx < -pitch || dy < -pitch || dx > w + pitch || dy > h + pitch) continue;
        // Sharpened against a wider box, so edges and small type hold up
        // at a fine screen instead of melting into their surroundings.
        var light = boxLight(dx, dy, pitch / 2);
        light += HALFTONE_SHARPEN * (light - boxLight(dx, dy, pitch * 2));
        light = Math.min(1, Math.max(0, light));
        xs.push(dx);
        ys.push(dy);
        tones.push(reversed ? light : 1 - light);
      }
    }

    // Stretch to the full range, so a pale placeholder still prints from
    // clean ground to dots that close up.
    var sorted = tones.slice().sort(function (p, q) { return p - q; });
    var lo = sorted[Math.floor(sorted.length * 0.01)];
    var hi = sorted[Math.floor(sorted.length * 0.995)];
    var range = Math.max(hi - lo, 0.05);

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var dotX = [];
    var dotY = [];
    var dotR = [];
    for (var k = 0; k < tones.length; k++) {
      var ink = Math.min(1, Math.max(0, ((tones[k] - lo) / range - 0.03) / 0.97));
      if (ink <= 0) continue;
      var r = HALFTONE_GROW * pitch * Math.sqrt(ink) * dpr;
      if (r < 0.35) continue;
      dotX.push(xs[k] * dpr);
      dotY.push(ys[k] * dpr);
      dotR.push(r);
    }

    var n = dotR.length;
    var wait = new Float32Array(n);
    for (var j = 0; j < n; j++) wait[j] = Math.random();
    done({
      dots: true,
      canvas: canvas,
      pw: Math.round(w * dpr),
      ph: Math.round(h * dpr),
      dpr: dpr,
      n: n,
      x: Float32Array.from(dotX),
      y: Float32Array.from(dotY),
      r: Float32Array.from(dotR),
      wait: wait,
      grow: 1,
      colours: reversed ?
        { ink: Engrave.config.paper, ground: Engrave.config.ink } :
        { ink: Engrave.config.ink, ground: inkOnly ? null : Engrave.config.paper },
      shown: false
    });
  };

  var drawDots = function (p) {
    var ctx = p.ctx;
    ctx.clearRect(0, 0, p.canvas.width, p.canvas.height);
    if (p.colours.ground) {
      ctx.fillStyle = p.colours.ground;
      ctx.fillRect(0, 0, p.canvas.width, p.canvas.height);
    }
    if (!p.shown) return;
    ctx.fillStyle = p.colours.ink;
    // The soft edge only on the finished screen: a blur costs a full pass
    // of the canvas, and the swell's steps are gone in a blink.
    if (HALFTONE_FUZZ && p.grow >= 1) ctx.filter = "blur(" + (HALFTONE_FUZZ * p.dpr).toFixed(2) + "px)";
    ctx.beginPath();
    for (var i = 0; i < p.n; i++) {
      var r = p.r[i] * p.grow;
      if (p.grow < 1) {
        // Each dot swells in its own time while the screen comes up.
        var t = Math.min(1, Math.max(0, (p.grow * 1.6 - p.wait[i] * 0.6)));
        r = p.r[i] * (1 - (1 - t) * (1 - t));
      }
      if (r < 0.2) continue;
      ctx.moveTo(p.x[i] + r, p.y[i]);
      ctx.arc(p.x[i], p.y[i], r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.filter = "none";
  };

  /* Draw a print as it stands: bare, or (once it is shown) every line, at
     home or wherever its flight has it. */
  var drawPrint = function (p) {
    if (p.dots) {
      drawDots(p);
      return;
    }
    var ctx = p.ctx;
    if (p.shown) {
      Engrave.draw(ctx, p, p.colours, p.flying);
      return;
    }
    ctx.clearRect(0, 0, p.canvas.width, p.canvas.height);
    if (p.colours.ground) {
      ctx.fillStyle = p.colours.ground;
      ctx.fillRect(0, 0, p.canvas.width, p.canvas.height);
    }
  };

  /* The entrance, once per image as it first comes into view. Every length of
     line starts thrown outward from the picture's centre by a random amount,
     some of them off the canvas altogether, and is pulled home like a
     filing to a magnet: slowly at first, then harder as it closes, landing
     with a snap. Lines only ever move by whole spacings, so the motion
     steps like the rest of the site rather than gliding. */
  var assemble = function (state) {
    var p = state.print;
    if (p.dots) {
      /* The screen comes up as its dots swell into place, in a few steps
         like the rest of the site's ink rather than every frame: a picture
         is thousands of dots, and redrawing them all each frame, a screen
         of pictures at once, is what made the page stutter. */
      p.shown = true;
      p.grow = 0;
      state.phase = "assembling";
      var begin = 0;
      var swell = function (now) {
        if (state.print !== p) return;
        if (!begin) begin = now;
        var g = Math.min(1, (now - begin) / ASSEMBLE_MS);
        g = g >= 1 ? 1 : Math.floor(g * SWELL_STEPS) / SWELL_STEPS;
        if (g !== p.grow) {
          p.grow = g;
          drawDots(p);
        }
        if (p.grow < 1) requestAnimationFrame(swell);
        else state.phase = "done";
      };
      requestAnimationFrame(swell);
      return;
    }
    Engrave.scatter(p, Math.random, 0.3, 1.2, 5, ASSEMBLE_STAGGER);
    p.shown = true;
    p.flying = true;
    state.phase = "assembling";

    var start = 0;
    var frame = function (now) {
      // Laid out again mid-flight (a resize): the new layout drew itself whole.
      if (state.print !== p) return;
      if (!start) start = now;
      var moving = Engrave.settle(p, now - start, ASSEMBLE_MS);
      p.flying = moving;
      drawPrint(p);
      if (moving) requestAnimationFrame(frame);
      else {
        state.phase = "done";
        if (state.redraw) state.redraw();
      }
    };
    requestAnimationFrame(frame);
  };

  /* The pupils. Each lens's own pupil looks from that lens, so they turn in
     together toward a pointer close by. A pupil travels as far as its rim
     and is cut off by the lens, as if behind it; it is a plain disc of ink,
     like the pointer (section 6), and a blink squashes it shut. The lenses'
     corner of the finished print is laid back first each frame, so the
     print's own pixels are kept once a print. */
  var drawEyes = function (state) {
    var p = state.print;
    var ctx = p.ctx;
    var pr = p.pr;
    var s = p.imgScale;
    var W = p.canvas.width;
    var H = p.canvas.height;

    if (!p.still) {
      var bx = Math.max(0, Math.floor((p.gx + (LENSES[0].cx - LENSES[0].rx - 8) * s) * pr));
      var by = Math.max(0, Math.floor((p.gy + (LENSES[0].cy - LENSES[0].ry - 8) * s) * pr));
      var image = ctx.createImageData(W, H);
      new Uint32Array(image.data.buffer).set(Engrave.pixels(p, p.colours, W, H));
      p.still = {
        image: image,
        x: bx,
        y: by,
        w: Math.min(W, Math.ceil((p.gx + (LENSES[1].cx + LENSES[1].rx + 8) * s) * pr)) - bx,
        h: Math.min(H, Math.ceil((p.gy + (LENSES[1].cy + LENSES[1].ry + 8) * s) * pr)) - by,
        lens: new Path2D(LENS_PATH)
      };
    }
    var still = p.still;
    ctx.putImageData(still.image, 0, 0, still.x, still.y, still.w, still.h);

    var look = state.look;
    var open = 1 - state.blink;
    var r = PUPIL * s;
    ctx.fillStyle = p.colours.ink;
    LENSES.forEach(function (lens, i) {
      var eye = look[i];
      var lx = p.gx + lens.cx * s;
      var ly = p.gy + lens.cy * s;
      var px = lx + eye.x * (lens.rx * s - r);
      var py = ly + eye.y * (lens.ry * s - r);
      ctx.save();
      // The lens, mirrored for the right
      ctx.setTransform(pr * s * (i ? -1 : 1), 0, 0, pr * s, pr * (p.gx + (i ? GLASSES_W * s : 0)), pr * p.gy);
      ctx.clip(still.lens);
      ctx.setTransform(pr, 0, 0, pr, 0, 0);
      ctx.beginPath();
      ctx.ellipse(px, py, r, Math.max(r * open, 0.5), 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();
    });
  };

  /* Set the pupils going: drawn once the print has assembled and whenever it
     is drawn afresh; with follow, eased toward the pointer and blinking. */
  var watch = function (well, state, follow) {
    var look = state.look = [{ x: 0, y: 0, tx: 0, ty: 0 }, { x: 0, y: 0, tx: 0, ty: 0 }];
    state.blink = follow ? 1 : 0;   /* the eyes open once the glasses have assembled */
    var blinkFrom = 0;
    var last = 0;
    var queued = 0;

    var live = function () {
      return state.print && state.phase === "done";
    };
    var onScreen = function () {
      var box = well.getBoundingClientRect();
      return box.bottom > 0 && box.top < window.innerHeight && box.width > 0;
    };

    var frame = function (now) {
      queued = 0;
      if (!live()) return;
      var dt = last ? Math.min(now - last, 100) : 16.7;
      last = now;
      var ease = 1 - Math.pow(1 - LOOK_EASE, dt / 16.7);
      var settled = true;
      look.forEach(function (eye) {
        eye.x += (eye.tx - eye.x) * ease;
        eye.y += (eye.ty - eye.y) * ease;
        if (Math.abs(eye.tx - eye.x) < 0.002 && Math.abs(eye.ty - eye.y) < 0.002) {
          eye.x = eye.tx;
          eye.y = eye.ty;
        } else {
          settled = false;
        }
      });
      if (blinkFrom) {
        var t = (now - blinkFrom) / BLINK_MS;
        if (t >= 1) {
          state.blink = 0;
          blinkFrom = 0;
        } else {
          state.blink = state.blinkOpening ? 1 - t : 1 - Math.abs(1 - 2 * t);
        }
      }
      drawEyes(state);
      if (!settled || blinkFrom) queue();
      else last = 0;
    };
    var queue = function () {
      if (!queued) queued = requestAnimationFrame(frame);
    };

    var blink = function (opening) {
      if (blinkFrom || !live()) return;
      state.blinkOpening = opening;
      blinkFrom = performance.now();
      queue();
    };
    var blinkLater = function () {
      setTimeout(function () {
        if (!document.hidden && onScreen()) blink(false);
        blinkLater();
      }, 2500 + Math.random() * 4500);
    };

    // Called whenever the print is drawn afresh: on assembly and on resize.
    state.redraw = function () {
      if (!live()) return;
      if (state.blink === 1 && !blinkFrom) blink(true);
      drawEyes(state);
    };
    if (!follow) return;

    var aim = function (x, y) {
      var p = state.print;
      if (!p) return;
      var box = well.getBoundingClientRect();
      LENSES.forEach(function (lens, i) {
        var dx = x - (box.left + p.gx + lens.cx * p.imgScale);
        var dy = y - (box.top + p.gy + lens.cy * p.imgScale);
        var k = 1 / (Math.sqrt(dx * dx + dy * dy) + LOOK_REACH);
        look[i].tx = dx * k;
        look[i].ty = dy * k;
      });
      if (live() && onScreen()) queue();
    };

    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "mouse" || e.pointerType === "pen") aim(e.clientX, e.clientY);
    }, { passive: true });
    // The pointer has left the window: look back out of the page.
    document.documentElement.addEventListener("pointerleave", function () {
      look.forEach(function (eye) {
        eye.tx = 0;
        eye.ty = 0;
      });
      if (live()) queue();
    });
    blinkLater();
  };

  var wells = document.querySelectorAll(".project-item .c-shot, .c-portrait");

  if (wells.length && Engrave && "ResizeObserver" in window) {
    var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var states = new WeakMap();

    /* Assemble a print once it is both laid out and in view, and once the
       cell it sits in has landed: on arrival the page's own entrance slides
       every cell in (styles.css, section 20), and lines converging on a
       cell that is still moving read as one blur rather than two moves.
       Reduced motion skips straight to the finished picture. */
    var maybeAssemble = function (state) {
      if (state.phase !== "waiting" || !state.inView || !state.print) return;
      if (reduceMotion) {
        state.print.shown = true;
        state.phase = "done";
        drawPrint(state.print);
        if (state.redraw) state.redraw();
        return;
      }
      state.phase = "queued";
      var cell = state.canvas.closest(".cell");
      var landing = cell && cell.getAnimations ? cell.getAnimations() : [];
      Promise.all(landing.map(function (a) { return a.finished; }))
        .catch(function () {})
        .then(function () { assemble(state); });
    };

    /* A halftone is cut on the page's own thread, a few tens of
       milliseconds a picture. Cut back to back (every picture on Home at
       load, or after a resize) they froze the page for most of a second, so
       they queue and each is cut in a task of its own, letting the page
       scroll and draw in between. */
    var screens = [];
    var screening = false;
    var nextScreen = function () {
      var job = screens.shift();
      if (job) job();
      if (screens.length) setTimeout(nextScreen, 0);
      else screening = false;
    };
    var screenLater = function (job) {
      screens.push(job);
      if (!screening) {
        screening = true;
        setTimeout(nextScreen, 0);
      }
    };

    /* An engraving is cut off the page's own thread (js/engrave.js), a
       halftone in its own task. A newer size asked for meanwhile wins. */
    var relayout = function (well) {
      var state = states.get(well);
      var asked = state.asked = (state.asked || 0) + 1;
      var cut = state.dots ?
        function (cb) {
          screenLater(function () {
            if (asked === state.asked) layoutHalftone(state.img, state.canvas, state.inkOnly, cb);
          });
        } :
        function (cb) { layoutPrint(state.img, state.canvas, state.inkOnly, state.isObject, cb); };
      cut(function (p) {
        if (asked !== state.asked) return;
        if (!p) {
          // The canvas could not be read back: the image is simply the image.
          state.canvas.remove();
          well.classList.remove("is-printed");
          return;
        }
        state.canvas.width = p.pw;
        state.canvas.height = p.ph;
        p.ctx = state.canvas.getContext("2d");
        state.print = p;
        // Once a print has started to assemble, a new layout shows it whole.
        if (state.phase === "assembling" || state.phase === "done") {
          p.shown = true;
          state.phase = "done";
        }
        drawPrint(p);
        if (state.redraw) state.redraw();
        maybeAssemble(state);
      });
    };

    var reprint = new ResizeObserver(function (entries) {
      entries.forEach(function (entry) { relayout(entry.target); });
    });

    var arrive = "IntersectionObserver" in window && new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var state = states.get(entry.target);
        state.inView = true;
        arrive.unobserve(entry.target);
        maybeAssemble(state);
      });
    }, { threshold: 0.25 });

    wells.forEach(function (well) {
      var img = well.querySelector("img");
      if (!img) return;
      var canvas = document.createElement("canvas");
      canvas.className = "c-print";
      canvas.setAttribute("aria-hidden", "true");
      well.appendChild(canvas);
      // A transparent print needs the image under it hidden (styles.css), and
      // hidden from the first, rather than flashing until the print is cut.
      well.classList.add("is-printed");

      var inkOnly = well.classList.contains("c-portrait");
      // A project prints its object (data-object) over its real image, which
      // shows through on hover and focus. If the object will not load, the
      // image is simply the image.
      // The portrait stays an engraving, in fine line (FINE_SPACING, FINE_WEIGHT).
      var dots = HALFTONE && !inkOnly;
      var object = dots ? null : well.getAttribute("data-object");
      var source = object ? new Image() : img;
      var state = { img: source, isObject: !!object, dots: dots, canvas: canvas, inkOnly: inkOnly, print: null, inView: !arrive, phase: "waiting" };
      states.set(well, state);

      source.addEventListener("load", function () { relayout(well); });
      if (object) {
        source.addEventListener("error", function () { canvas.remove(); });
        source.src = object;
      }
      reprint.observe(well);
      if (arrive) arrive.observe(well);
      // The glasses' pupils, watching the pointer where there is one to watch.
      if (inkOnly && !dots) watch(well, state, finePointer && !reduceMotion);
    });
  }

  /* --- 6. The pointer --------------------------------------------------------
     With a mouse, the pointer is a disc of ink like the glasses' pupils
     (section 5). Over anything that can be clicked it takes a colour: a link
     to one of the nav's pages, that page's colour (About amber, a case study
     Work's rose); anything else, the colour of the page it is on. In a text
     field the system's own caret comes back. Its place is kept across a
     page change, so it holds still through the transition. Styles in
     styles.css, "The pointer". */
  var dotPointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  if (dotPointer.matches && document.body) {
    var root = document.documentElement;
    var dot = document.createElement("div");
    dot.className = "cursor-dot";
    dot.setAttribute("aria-hidden", "true");
    document.body.appendChild(dot);
    root.classList.add("has-dot");

    var CLICKABLE = "a[href], button, [role='button'], label, summary, select, .project-item";
    var TYPING = "input:not([type='button'], [type='submit'], [type='reset'], [type='checkbox'], [type='radio']), textarea, [contenteditable='true']";

    // Each nav page's colour, by path, as the nav itself sets it (its
    // block, the bright colour each page's cells are printed in).
    var hues = {};
    document.querySelectorAll(".cert-nav-links a[href]").forEach(function (a) {
      hues[pathOf(a.href)] = getComputedStyle(a).getPropertyValue("--block").trim();
    });
    function pathOf(href) {
      var url = new URL(href, location.href);
      if (url.origin !== location.origin) return null;
      return url.pathname.replace(/\.html$/, "").replace(/(.)\/$/, "$1").replace(/\/index$/, "/");
    }
    // What shows behind an element: its own background or its nearest
    // ancestor's.
    var groundOf = function (el) {
      for (; el && el.nodeType === 1; el = el.parentElement) {
        var bg = getComputedStyle(el).backgroundColor;
        if (bg && bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
      }
      return "";
    };
    var probe = document.createElement("span");
    var resolve = function (colour) {
      probe.style.color = "";
      probe.style.color = colour;
      dot.appendChild(probe);
      var rgb = getComputedStyle(probe).color;
      dot.removeChild(probe);
      return rgb;
    };
    var hueFor = function (el) {
      var link = el.closest("a[href]");
      var path = link && pathOf(link.href);
      // The case studies and the web index are Work's pages.
      if (path && (/^\/projects\//.test(path) || path === "/web")) path = "/work";
      var colour = path && hues[path] ? hues[path] :
        getComputedStyle(document.body).getPropertyValue("--block").trim();
      // A colour on its own colour would vanish (the nav's link to the
      // page you are on): ink there instead.
      return resolve(colour) === groundOf(el) ? "" : colour;
    };

    var place = function (x, y) {
      dot.style.transform = "translate(" + x + "px," + y + "px)";
    };

    // Where the pointer was on the page before, if this is a page change.
    try {
      var kept = JSON.parse(sessionStorage.getItem("sc-dot") || "null");
      var fromHere = document.referrer && new URL(document.referrer).origin === location.origin;
      if (kept && fromHere) {
        place(kept[0], kept[1]);
        dot.classList.add("is-on");
      }
    } catch (e) { /* storage off: it appears with the first move */ }

    var lastX = -1;
    var lastY = -1;
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      lastX = e.clientX;
      lastY = e.clientY;
      place(lastX, lastY);
      dot.classList.add("is-on");
    }, { passive: true });

    document.addEventListener("pointerover", function (e) {
      var el = e.target instanceof Element ? e.target : null;
      if (!el) return;
      var typing = el.closest(TYPING);
      var hit = !typing && el.closest(CLICKABLE);
      dot.classList.toggle("is-typing", !!typing);
      dot.style.backgroundColor = hit ? hueFor(hit) : "";
    });
    root.addEventListener("pointerleave", function () {
      dot.classList.remove("is-on");
    });
    window.addEventListener("pagehide", function () {
      try {
        sessionStorage.setItem("sc-dot", lastX < 0 ? "null" : JSON.stringify([lastX, lastY]));
      } catch (e) { /* storage off */ }
    });
  }
})();
