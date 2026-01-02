// Setup Canvases
const canvasLeft = document.getElementById('canvas-left');
const canvasRight = document.getElementById('canvas-right');
const ctxLeft = canvasLeft.getContext('2d', { alpha: true });
const ctxRight = canvasRight.getContext('2d', { alpha: true });

// Offscreen Buffer
const buffer = document.createElement('canvas');
const ctx = buffer.getContext('2d', { alpha: true });

let width, height;
const dpr = window.devicePixelRatio || 1;

// Get the Book container dimensions to match
const bookElement = document.getElementById('book');

function resize() {
    // We want the canvas to match the Book's dimensions exactly
    // The book is 90vw width (max 1200px) and 16/9 aspect ratio
    const rect = bookElement.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    
    // Resize Buffer
    buffer.width = width * dpr;
    buffer.height = height * dpr;
    ctx.scale(dpr, dpr);
    
    // Resize Visible Canvases
    canvasLeft.width = width * dpr;
    canvasLeft.height = height * dpr;
    // No scale needed for drawImage, but if we drew directly we would
    
    canvasRight.width = width * dpr;
    canvasRight.height = height * dpr;
}
window.addEventListener('resize', resize);

// Initial Resize needs to wait for layout
setTimeout(resize, 0);

// Animation State
const particles = [];
let phase = 'launch'; // launch, explode, celebrate
let launchTime = 0;
let explosionTime = 0;
let textAlpha = 1; // Text visible immediately
let morphProgress = 0;

// Colors
const colors = [
    {r: 255, g: 182, b: 193}, // Light Pink
    {r: 255, g: 223, b: 186}, // Peach
    {r: 225, g: 190, b: 231}, // Lavender
    {r: 179, g: 229, b: 252}, // Light Blue
    {r: 255, g: 249, b: 196}  // Lemon
];

// --------------------------------------------------------
// Morphing Logic (Point Definitions)
// --------------------------------------------------------
function getPointsForDigit(digit, count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        let x, y;
        if (digit === 5) {
            // 5: Top Right -> Top Left -> Mid Left -> Mid Right -> Bot Right -> Bot Left
            // Normalized roughly to 0..1 box
            if (t < 0.25) { // Top bar
                x = 0.8 - (t/0.25) * 0.6; y = 0.1;
            } else if (t < 0.5) { // Down stroke
                x = 0.2; y = 0.1 + ((t-0.25)/0.25) * 0.4;
            } else { // Bottom loop
                const ct = (t - 0.5) / 0.5;
                const angle = -Math.PI/2 + ct * 1.6 * Math.PI;
                x = 0.5 + Math.cos(angle) * 0.35;
                y = 0.6 + Math.sin(angle) * 0.3;
            }
        } else if (digit === 6) {
            // 6: Top Right -> Curve Left/Down -> Loop
            // Spiral
            const angle = 0.2 + t * 3.5 * Math.PI; // Spiral
            // We want it to look like a 6.
            // Start top rightish
            if (t < 0.4) { // Stem
                const ct = t / 0.4;
                x = 0.7 - ct * 0.55; 
                y = 0.1 + ct * 0.5;
            } else { // Loop
                const ct = (t - 0.4) / 0.6;
                const angle = -Math.PI + ct * 2 * Math.PI;
                x = 0.5 + Math.cos(angle) * 0.35;
                y = 0.6 + Math.sin(angle) * 0.3;
            }
        }
        pts.push({x, y});
    }
    return pts;
}

const digitPointsCount = 100;
const points5 = getPointsForDigit(5, digitPointsCount);
const points6 = getPointsForDigit(6, digitPointsCount);

// --------------------------------------------------------
// Particle System Configuration
// --------------------------------------------------------
const particleConfig = {
    emissionRate: 200,          // Number of particles per explosion
    lifetime: 1.5,              // Lifetime in seconds
    sizeStart: 2,               // Base starting size
    sizeVariance: 4,            // Random addition to size
    velocityMin: 0.5,           // Min velocity units
    velocityMax: 2.0,           // Max velocity units
    colorStart: {r: 255, g: 165, b: 0}, // Orange
    colorEnd: {r: 255, g: 255, b: 0}    // Yellow
};

// --------------------------------------------------------
// Particle System
// --------------------------------------------------------
// Object Pool for performance
const particlePool = [];
const maxParticles = 1000;

function getParticleFromPool() {
    if (particlePool.length > 0) return particlePool.pop();
    return new Particle(0, 0, 'none'); // Dummy init
}

function releaseParticleToPool(p) {
    if (particlePool.length < maxParticles) {
        particlePool.push(p);
    }
}

class Particle {
    constructor(x, y, type) {
        this.init(x, y, type);
    }

    init(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.vx = 0;
        this.vy = 0;
        this.life = 1.0;
        this.decay = 0.005 + Math.random() * 0.01;
        this.color = colors[Math.floor(Math.random() * colors.length)];
        this.size = 2;
        this.startSize = 2;
        
        if (type === 'rocket') {
            this.vy = -height * 0.008; 
            this.decay = 0;
            this.color = {r:255, g:240, b:200};
            this.size = 3;
            this.startSize = 3;
        } else if (type === 'spark') {
            const angle = Math.random() * Math.PI * 2;
            const speed = (Math.random() * 1.5 + 0.2) * (width/1000); 
            this.vx = Math.cos(angle) * speed;
            this.vy = Math.sin(angle) * speed;
            this.size = Math.random() * 2 + 1;
            this.startSize = this.size;
            this.decay = 0.003 + Math.random() * 0.005; 
        } else if (type === 'ember') {
            // New Fire/Ember Particle for Explosion using Config
            const angle = Math.random() * Math.PI * 2;
            
            // Velocity based on config
            // (width / 400) is a scale factor to keep it responsive
            const vMin = particleConfig.velocityMin;
            const vMax = particleConfig.velocityMax;
            const speed = (Math.random() * (vMax - vMin) + vMin) * (width / 400); 
            
            this.vx = Math.cos(angle) * speed;
            this.vy = Math.sin(angle) * speed;
            
            this.life = 1.0; // Normalized life
            // Decay to last 'lifetime' seconds at 60fps
            this.decay = 1.0 / (60 * particleConfig.lifetime);
            
            // Size based on config
            this.size = Math.random() * particleConfig.sizeVariance + particleConfig.sizeStart;
            this.startSize = this.size;
            
            // Initial color: Start Color
            this.color = {...particleConfig.colorStart};
        } else if (type === 'bokeh') {
            this.vx = (Math.random() - 0.5) * 0.2;
            this.vy = (Math.random() - 0.5) * 0.2;
            this.size = Math.random() * 20 + 10;
            this.life = Math.random();
            this.decay = 0.001;
            this.color = {r:255, g:255, b:255};
        } else if (type === 'goldDust') {
            this.vx = (Math.random() - 0.5) * 0.5;
            this.vy = (Math.random() - 0.5) * 0.5;
            this.size = Math.random() * 1.5;
            this.life = Math.random();
            this.decay = 0; 
            this.color = {r:212, g:175, b:85};
        }
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        
        if (this.type === 'rocket') {
            this.vy += height * 0.00008; 
            if (Math.random() > 0.1) {
                const trail = getParticleFromPool();
                trail.init(this.x, this.y, 'spark');
                trail.vx = (Math.random() - 0.5) * 0.2;
                trail.vy = 0.5;
                trail.life = 0.5;
                trail.decay = 0.03;
                trail.color = {r:255, g:220, b:150};
                trail.size = 1.5;
                particles.push(trail);
            }
        } else if (this.type === 'ember') {
            this.vx *= 0.96; // Drag
            this.vy *= 0.96;
            this.vy -= 0.2; // Subtle floating upward (heat)
            this.life -= this.decay;
            
            // Size reduction proportional to fade-out
            this.size = this.startSize * (this.life > 0 ? this.life : 0);
            
            // Color Gradient: Start -> End
            const progress = 1 - Math.max(0, this.life); // 0 -> 1
            
            const start = particleConfig.colorStart;
            const end = particleConfig.colorEnd;
            
            this.color.r = start.r + (end.r - start.r) * progress;
            this.color.g = start.g + (end.g - start.g) * progress;
            this.color.b = start.b + (end.b - start.b) * progress;
            
        } else if (this.type === 'bokeh') {
            if (this.x < 0 || this.x > width) this.vx *= -1;
            if (this.y < 0 || this.y > height) this.vy *= -1;
            this.life += (Math.random() - 0.5) * 0.01; 
            if (this.life > 0.4) this.life = 0.4;
            if (this.life < 0.1) this.life = 0.1;
        } else if (this.type === 'goldDust') {
            if (this.x < 0) this.x = width;
            if (this.x > width) this.x = 0;
            if (this.y < 0) this.y = height;
            if (this.y > height) this.y = 0;
            this.life = 0.6 + Math.sin(performance.now() * 0.005 + this.x) * 0.3; 
        } else {
            this.vx *= 0.98; 
            this.vy *= 0.98;
            this.vy += height * 0.00005; 
            this.life -= this.decay;
        }
    }

    draw(c) {
        if (this.type === 'bokeh') {
            c.fillStyle = `rgba(255, 230, 240, ${this.life * 0.5})`;
            c.beginPath();
            c.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            c.fill();
        } else if (this.type === 'goldDust') {
            c.fillStyle = `rgba(212, 175, 85, ${this.life})`;
            c.beginPath();
            c.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            c.fill();
        } else if (this.type === 'ember') {
            // Glowing effect - Optimized (No shadowBlur for performance)
            // Use 'lighter' for additive blending which simulates glow cheaply
            c.globalCompositeOperation = 'lighter'; 
            c.fillStyle = `rgba(${this.color.r}, ${this.color.g}, ${this.color.b}, ${this.life})`;
            c.beginPath();
            c.arc(this.x | 0, this.y | 0, this.size, 0, Math.PI * 2);
            c.fill();
            c.globalCompositeOperation = 'source-over'; // Reset immediately
        } else {
            c.fillStyle = `rgba(${this.color.r}, ${this.color.g}, ${this.color.b}, ${this.life})`;
            c.beginPath();
            c.arc(this.x | 0, this.y | 0, this.size, 0, Math.PI * 2);
            c.fill();
            
            // Spark optimization: Only shadow if very prominent, otherwise skip
            if (this.type === 'spark' && this.life > 0.5 && particles.length < 100) {
                c.shadowBlur = 5; // Reduced blur radius
                c.shadowColor = `rgba(${this.color.r}, ${this.color.g}, ${this.color.b}, 0.4)`;
                c.fill();
                c.shadowBlur = 0;
            }
        }
    }
}

// --------------------------------------------------------
// Animation Loop
// --------------------------------------------------------
let rocket = null;
let bgParticlesInitialized = false;
let lastFrameTime = 0;
// Target 60 FPS for smooth particles
const fps = 60;
const frameInterval = 1000 / fps;

function initBgParticles() {
    if (bgParticlesInitialized) return;
    // Bokeh
    for (let i = 0; i < 15; i++) {
        const p = getParticleFromPool();
        p.init(Math.random() * width, Math.random() * height, 'bokeh');
        particles.push(p);
    }
    // Gold Dust
    for (let i = 0; i < 40; i++) {
        const p = getParticleFromPool();
        p.init(Math.random() * width, Math.random() * height, 'goldDust');
        particles.push(p);
    }
    bgParticlesInitialized = true;
}

function spawnRocket() {
    rocket = getParticleFromPool();
    rocket.init(width / 2, height, 'rocket');
    particles.push(rocket);
    launchTime = performance.now();
}

function explodeRocket() {
    // Remove rocket
    const idx = particles.indexOf(rocket);
    if (idx > -1) {
        releaseParticleToPool(particles[idx]);
        particles.splice(idx, 1);
    }
    rocket = null;

    // Create Main Explosion - Fire/Embers
    const cx = width / 2;
    const cy = height * 0.35;
    
    // High-intensity emission (100% opacity start)
    // particles for dense burst based on config
    for (let i = 0; i < particleConfig.emissionRate; i++) {
        const p = getParticleFromPool();
        p.init(cx, cy, 'ember');
        particles.push(p);
    }
    
    phase = 'explode';
    explosionTime = performance.now();
    
    // Show "Tap to Open" after delay
    setTimeout(() => {
        const prompt = document.getElementById('prompt');
        if (prompt) prompt.style.opacity = 1;
    }, 4000);
}

function drawFlourish(c, x, y, width, isTop) {
    c.strokeStyle = "rgba(212, 175, 85, 0.4)";
    c.lineWidth = 1;
    c.beginPath();
    const w = width * 0.3;
    const h = 10 * (isTop ? -1 : 1);
    c.moveTo(x - w, y);
    c.bezierCurveTo(x - w/2, y + h, x + w/2, y + h, x + w, y);
    c.stroke();
    
    // Tiny diamond
    c.fillStyle = "rgba(212, 175, 85, 0.6)";
    c.beginPath();
    c.moveTo(x, y + h - 3);
    c.lineTo(x + 3, y + h);
    c.lineTo(x, y + h + 3);
    c.lineTo(x - 3, y + h);
    c.fill();
}

function loop(ts) {
    requestAnimationFrame(loop);

    if (!ctx || !width) return;

    // FPS Throttle
    const elapsed = ts - lastFrameTime;
    if (elapsed < frameInterval) return;
    lastFrameTime = ts - (elapsed % frameInterval);

    if (!bgParticlesInitialized) initBgParticles();

    // 1. Clear Buffer
    ctx.clearRect(0, 0, width, height);
    
    // 2. Update Logic
    if (phase === 'launch') {
        if (!rocket) spawnRocket();
        // Trigger explosion when slow enough
        if (rocket && rocket.vy >= -1) {
            explodeRocket();
        }
    } else if (phase === 'explode') {
        // Continuous gentle fireworks - minimal
        if (Math.random() < 0.01) {
             const x = width * 0.3 + Math.random() * width * 0.4;
             const y = height * 0.2 + Math.random() * height * 0.3;
             for(let k=0; k<15; k++) {
                 const p = getParticleFromPool();
                 p.init(x, y, 'ember'); // Use ember for secondary too
                 p.size = Math.random() * 2 + 1; // Smaller secondary
                 p.startSize = p.size;
                 particles.push(p);
             }
        }
    }

    // 3. Update & Draw Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw(ctx);
        if (p.life <= 0 && p.type !== 'bokeh' && p.type !== 'goldDust') {
            releaseParticleToPool(p);
            particles.splice(i, 1);
        }
    }

    // 4. Draw Text
    if (textAlpha > 0) {
        ctx.globalAlpha = textAlpha;
        
        // "Happy New Year"
        const fontSizeTitle = Math.min(width * 0.08, 60);
        ctx.font = `400 ${fontSizeTitle}px "Great Vibes", cursive`;
        ctx.fillStyle = '#4a3b3b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // Gradient Glow behind text
        const glow = ctx.createRadialGradient(width/2, height*0.5, 0, width/2, height*0.5, width*0.4);
        glow.addColorStop(0, "rgba(255, 255, 255, 0.8)");
        glow.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.save();
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
        
        // Shadow for depth
        ctx.shadowColor = "rgba(100, 70, 70, 0.1)";
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;
        
        ctx.fillText("Happy New Year", width / 2, height * 0.4);
        
        // Flourishes
        drawFlourish(ctx, width/2, height * 0.33, width, true);
        drawFlourish(ctx, width/2, height * 0.47, width, false);
        
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        
        // "2026" - UNIFORM
        const fontSizeNum = Math.min(width * 0.15, 120);
        ctx.font = `700 ${fontSizeNum}px "Playfair Display", serif`;
        const numY = height * 0.6;
        
        const fullText = "2026";
        const fullW = ctx.measureText(fullText).width;
        const startX = (width - fullW) / 2;
        
        ctx.textAlign = 'left';
        
        // Draw 202
        ctx.fillStyle = '#4a3b3b';
        ctx.fillText("202", startX, numY);
        
        // Draw 6 - Perfectly Uniform
        const w202 = ctx.measureText("202").width;
        
        // Logic: 
        // - If phase is 'launch', show '5'.
        // - If phase is 'explode', transition '5' -> '6'.
        
        let opacity5 = 1;
        let opacity6 = 0;
        
        if (phase === 'launch') {
            opacity5 = 1;
            opacity6 = 0;
        } else if (phase === 'explode') {
            const transitionDuration = 2000;
            const progress = Math.min(1, (performance.now() - explosionTime) / transitionDuration);
            // Smooth Crossfade
            opacity5 = 1 - progress;
            opacity6 = progress;
        }
        
        // Draw 5
        if (opacity5 > 0) {
            ctx.save();
            ctx.globalAlpha = textAlpha * opacity5;
            ctx.fillText("5", startX + w202, numY);
            ctx.restore();
        }
        
        // Draw 6
        if (opacity6 > 0) {
            ctx.save();
            ctx.globalAlpha = textAlpha * opacity6;
            ctx.fillText("6", startX + w202, numY);
            ctx.restore();
        }
        
        ctx.globalAlpha = 1;
    }

    // 5. Blit Buffer to Visible Canvases
    ctxLeft.clearRect(0, 0, canvasLeft.width, canvasLeft.height);
    ctxRight.clearRect(0, 0, canvasRight.width, canvasRight.height);
    
    ctxLeft.drawImage(buffer, 0, 0);
    ctxRight.drawImage(buffer, 0, 0);
}

// Interaction
document.body.addEventListener('click', openBook);
document.body.addEventListener('touchstart', openBook);

let isOpen = false;

function openBook() {
    if (isOpen) return;
    if (phase !== 'explode') return; 
    
    isOpen = true;
    document.body.classList.add('is-open');
    
    // Hide prompt
    const prompt = document.getElementById('prompt');
    if (prompt) prompt.style.opacity = 0;
}

// Check for skipIntro parameter
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('skipIntro') === 'true') {
    // Skip launch and explosion, go straight to open book
    phase = 'explode';
    textAlpha = 1;
    rocket = null; // No rocket needed
    
    // Open the book immediately
    isOpen = true;
    document.body.classList.add('is-open');
    
    // Hide prompt
    const prompt = document.getElementById('prompt');
    if (prompt) {
        prompt.style.opacity = 0;
        prompt.style.display = 'none'; // Ensure it's gone
    }
}

// Start
requestAnimationFrame(loop);
