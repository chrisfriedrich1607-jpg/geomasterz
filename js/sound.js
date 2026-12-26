      /* ======================================================================
         2. SOUND-ENGINE (WEB AUDIO API – VARIANTE 1: WARM & FEST + MEILENSTEINE)
         ====================================================================== */
      const Sound = (() => {
        let ctx = null;
        let masterFilter = null;
        let muted = localStorage.getItem('gm_muted') === '1';

        function ensureContext() {
          if (muted) return null;
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          if (!ctx) {
            ctx = new AudioCtx();
            masterFilter = ctx.createBiquadFilter();
            masterFilter.type = 'lowpass';
            masterFilter.frequency.value = 1400;
            masterFilter.Q.value = 0.7;
            masterFilter.connect(ctx.destination);
          }
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          return ctx;
        }

        function playTone(freq, startOffset, duration, gainPeak, type = 'sine') {
          const ac = ensureContext();
          if (!ac) return;
          const now = ac.currentTime + startOffset;
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, now);

          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

          osc.connect(gain);
          gain.connect(masterFilter);
          osc.start(now);
          osc.stop(now + duration + 0.02);
        }

        return {
          unlock() {
            ensureContext();
          },
          isMuted() {
            return muted;
          },
          toggleMute() {
            muted = !muted;
            localStorage.setItem('gm_muted', muted ? '1' : '0');
            if (!muted) this.playClick();
            return muted;
          },
          playClick() {
            playTone(320, 0, 0.055, 0.05, 'sine');
          },
          playCorrect() {
            // Ein fester, warmer Bestätigungston (F4 + Quinte C5 + leise Sub-Oktave F3)
            playTone(174.61, 0, 0.16, 0.06, 'sine');
            playTone(349.23, 0, 0.16, 0.13, 'sine');
            playTone(523.25, 0.045, 0.19, 0.1, 'sine');
          },
          playWrong() {
            // Weicher, gedämpfter Sinus-Doppelton
            playTone(210, 0, 0.14, 0.13, 'sine');
            playTone(155, 0.11, 0.22, 0.13, 'sine');
          },
          playMilestone() {
            // Warmer C-Dur-9 Arpeggio bei 5er-/10er-Streak & Level-Abschluss
            const notes = [261.63, 329.63, 392.0, 493.88, 587.33, 783.99];
            notes.forEach((f, idx) => {
              playTone(f, idx * 0.055, 0.28, 0.1, 'sine');
            });
          }
        };
      })();

      window.addEventListener('pointerdown', () => Sound.unlock(), { once: true });

      /* ======================================================================
         3. KONFETTI-ENGINE
         ====================================================================== */
      const Confetti = (() => {
        const canvas = document.getElementById('confetti-canvas');
        const ctx = canvas.getContext('2d');
        let particles = [];
        let rafId = null;

        function resize() {
          canvas.width = window.innerWidth;
          canvas.height = window.innerHeight;
        }
        window.addEventListener('resize', resize);
        resize();

        const COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#a855f7', '#f43f5e', '#fde047'];

        function loop() {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.22;
            p.rot += p.vrot;
            p.alpha -= 0.012;
            if (p.alpha <= 0 || p.y > canvas.height + 20) {
              particles.splice(i, 1);
              continue;
            }
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.alpha);
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
          }
          if (particles.length > 0) {
            rafId = requestAnimationFrame(loop);
          } else {
            rafId = null;
          }
        }

        return {
          burst(count = 55) {
            const cx = canvas.width / 2;
            const cy = canvas.height * 0.38;
            for (let i = 0; i < count; i++) {
              const angle = (Math.random() * Math.PI * 2);
              const speed = 3 + Math.random() * 8;
              particles.push({
                x: cx,
                y: cy,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 4,
                w: 6 + Math.random() * 5,
                h: 4 + Math.random() * 4,
                rot: Math.random() * Math.PI,
                vrot: (Math.random() - 0.5) * 0.25,
                alpha: 1,
                color: COLORS[i % COLORS.length]
              });
            }
            if (!rafId) rafId = requestAnimationFrame(loop);
          }
        };
      })();
