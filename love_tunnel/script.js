// Configuration
const config = {
    tunnelSpeed: 5, // Pixels per frame
    spawnInterval: 60, // Frames between spawns
    maxDepth: 3000, // How far back items spawn
    removeDepth: 500, // Z-position where items are removed (behind camera)
    cameraZ: 0,
    colors: ["#ff00ff", "#bd00ff", "#00ffff", "#ff0066"],
    images: [
        'img/polaroid.jpg',
        // Generative list 1-30 will be handled in logic, but we can list some here as defaults
        'img/1.jpg', 'img/2.jpg', 'img/3.jpg', 'img/4.jpg', 'img/5.jpg'
    ]
};

// --------------------------------------------------------
// Image Discovery Logic
// --------------------------------------------------------
// We can't scan directories in client-side JS, so we try to load a range of potential filenames.
const validImages = [];
// Add common extensions including JFIF which is common on Windows
const extensions = ['jpg', 'jpeg', 'png', 'jfif', 'webp', 'JPG', 'JPEG', 'PNG'];
const potentialImages = [];

// Add specific named files
extensions.forEach(ext => potentialImages.push(`img/polaroid.${ext}`));

// Add numbered files 1-50
for (let i = 1; i <= 50; i++) {
    extensions.forEach(ext => {
        potentialImages.push(`img/${i}.${ext}`);
    });
}

// Pre-load/Check images
potentialImages.forEach(src => {
    const img = new Image();
    img.onload = () => {
        console.log("Found image:", src);
        validImages.push(src);
    };
    img.src = src;
});

// State
let items = [];
let particles = [];
let frame = 0;
let isRunning = false;
const tunnel = document.getElementById('tunnel');
// const startOverlay = document.getElementById('start-overlay'); // Removed

// --------------------------------------------------------
// Starfield Background (Canvas)
// --------------------------------------------------------
const canvas = document.getElementById('starfield');
const ctx = canvas.getContext('2d');
let width, height;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}
window.addEventListener('resize', resize);
resize();

const stars = [];
for (let i = 0; i < 200; i++) {
    stars.push({
        x: Math.random() * width - width / 2,
        y: Math.random() * height - height / 2,
        z: Math.random() * 2000,
        o: Math.random()
    });
}

function updateStars() {
    // Semi-transparent clear for trail effect
    ctx.fillStyle = 'rgba(5, 0, 16, 0.3)';
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;

    stars.forEach(star => {
        star.z -= config.tunnelSpeed * 2; // Move stars faster
        if (star.z <= 0) {
            star.z = 2000;
            star.x = Math.random() * width - width / 2;
            star.y = Math.random() * height - height / 2;
        }

        const scale = 800 / (800 + star.z); // Perspective projection
        const x2d = cx + star.x * scale;
        const y2d = cy + star.y * scale;
        const s = (1 - star.z / 2000) * 3;

        ctx.fillStyle = `rgba(255, 255, 255, ${star.o})`;
        ctx.beginPath();
        ctx.arc(x2d, y2d, s, 0, Math.PI * 2);
        ctx.fill();
    });
}

// --------------------------------------------------------
// 3D Tunnel Logic (DOM)
// --------------------------------------------------------

class TunnelItem {
    constructor(type) {
        this.type = type; // 'text' or 'polaroid'
        this.z = -config.maxDepth; // Spawn far away
        this.x = (Math.random() - 0.5) * window.innerWidth * 1.5; // Random spread
        this.y = (Math.random() - 0.5) * window.innerHeight * 1.5;
        
        // Random rotation
        this.rx = (Math.random() - 0.5) * 30;
        this.ry = (Math.random() - 0.5) * 30;
        this.rz = (Math.random() - 0.5) * 10;
        
        this.element = document.createElement('div');
        this.element.classList.add('tunnel-item');
        
        if (type === 'text') {
            this.setupText();
        } else if (type === 'polaroid') {
            this.setupPolaroid();
        } else if (type === 'heart') {
            this.setupHeart();
        }
        
        tunnel.appendChild(this.element);
        
        // Initial opacity fade in logic handled in update
        this.element.style.opacity = 0;
    }

    setupText() {
        this.element.classList.add('love-text');
        const phrase = config.phrases[Math.floor(Math.random() * config.phrases.length)];
        // Wrap letters in spans for explosion effect
        this.element.innerHTML = phrase.split('').map(char => 
            char === ' ' ? '<span>&nbsp;</span>' : `<span>${char}</span>`
        ).join('');
        
        // Random Neon Color
        const color = config.colors[Math.floor(Math.random() * config.colors.length)];
        this.element.style.color = '#fff';
        this.element.style.textShadow = `0 0 10px ${color}, 0 0 20px ${color}, 0 0 40px ${color}`;
    }

    setupPolaroid() {
        this.element.classList.add('polaroid');
        
        // Use valid detected images if available, otherwise try potential ones
        let sourceList = validImages.length > 0 ? validImages : potentialImages;
        
        // Pick a random image
        const imgSrc = sourceList[Math.floor(Math.random() * sourceList.length)];
        
        // Create DOM elements manually to handle events properly
        const inner = document.createElement('div');
        inner.classList.add('polaroid-inner');
        
        const img = document.createElement('img');
        img.classList.add('polaroid-img');
        img.alt = "Memory";
        
        // Error handling: If image fails, try to recover or remove
        img.onerror = () => {
            if (validImages.length > 0) {
                // If we have valid images now, try one of them
                const newSrc = validImages[Math.floor(Math.random() * validImages.length)];
                // Avoid infinite loops if the valid image somehow fails too (unlikely)
                if (img.src.includes(newSrc)) {
                    this.element.remove();
                } else {
                    img.src = newSrc;
                }
            } else {
                // No valid images yet, just remove this polaroid to avoid showing blank
                this.element.remove();
            }
        };
        
        img.src = imgSrc;
        
        inner.appendChild(img);
        this.element.appendChild(inner);
        
        // Click Interaction
        this.element.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent falling through
            this.triggerInteraction();
        });
        
        // Touch Interaction
        this.element.addEventListener('touchstart', (e) => {
            e.stopPropagation();
            this.triggerInteraction();
        }, {passive: true});
    }

    setupHeart() {
        this.element.classList.add('heart-particle');
        this.element.innerHTML = '❤';
        this.x *= 2; // Spread hearts wider
        this.y *= 2;
        this.element.style.color = config.colors[Math.floor(Math.random() * config.colors.length)];
    }

    triggerInteraction() {
        // 1. Open Modal with the image
        const imgElement = this.element.querySelector('.polaroid-img');
        if (imgElement && imgElement.src) {
            openModal(imgElement.src);
        }

        // 2. Animate Polaroid (Optional, keeping it for visual feedback)
        // Removed to prevent "buggy" look as requested by user
        // this.element.classList.add('clicked-polaroid');
        
        // 3. Explode nearby text
        explodeNearbyText(this);
    }

    update() {
        this.z += config.tunnelSpeed;
        
        // Calculate 3D transform
        // We use CSS translate3d. 
        // Note: In CSS 3D, Z grows towards camera.
        
        this.element.style.transform = `
            translate3d(${this.x}px, ${this.y}px, ${this.z}px)
            rotateX(${this.rx}deg)
            rotateY(${this.ry}deg)
            rotateZ(${this.rz}deg)
        `;
        
        // Fade in logic (0 to 1 as it gets closer to -2000)
        const distance = Math.abs(this.z);
        if (distance > 2000) {
            this.element.style.opacity = Math.max(0, 1 - (distance - 2000) / 1000);
        } else {
            this.element.style.opacity = 1;
        }

        // Cleanup
        if (this.z > config.removeDepth) {
            this.remove();
            return false; // Dead
        }
        return true; // Alive
    }

    remove() {
        if (this.element && this.element.parentNode) {
            this.element.parentNode.removeChild(this.element);
        }
    }
}

function explodeNearbyText(sourceItem) {
    // Find text items currently visible
    items.forEach(item => {
        if (item.type === 'text' && Math.abs(item.z - sourceItem.z) < 1000) {
            // It's close enough Z-wise
            const spans = item.element.querySelectorAll('span');
            spans.forEach(span => {
                // Random explosion vector
                const dx = (Math.random() - 0.5) * 500;
                const dy = (Math.random() - 0.5) * 500 - 500; // Float up
                const r = (Math.random() - 0.5) * 720;
                
                span.style.transform = `translate(${dx}px, ${dy}px) rotate(${r}deg) scale(0)`;
                span.style.opacity = '0';
                span.style.filter = 'blur(10px)';
            });
        }
    });
}

// --------------------------------------------------------
// Main Loop
// --------------------------------------------------------

function loop() {
    if (!isRunning) return;
    
    updateStars();

    // Spawn Items
    if (frame % config.spawnInterval === 0) {
        // Spawn pattern: Only Polaroids as requested
        items.push(new TunnelItem('polaroid'));
    }

    // Update Items
    for (let i = items.length - 1; i >= 0; i--) {
        const alive = items[i].update();
        if (!alive) {
            items.splice(i, 1);
        }
    }

    frame++;
    requestAnimationFrame(loop);
}

// --------------------------------------------------------
// Start Interaction
// --------------------------------------------------------

// Messages Configuration
const polaroidMessages = {
    // Examples:
     '1': 'Our first movie together and first holding hands na hindi ko makakalimutan. Imbis na matakot, kinikilig ako.',
'2': 'This photo was the first photo that updated me na paalis ka na at aasikasuhin mo kulang mo document sa old school mo.',
'3': 'My cute little Barroma, bilis mo na lumaki. Cute cute ng baby na ‘yan!',
'4': 'This was the time that I caught feelings for you na di ko maintindihan. Nakatalikod ka na lang nga, in love pa din ako.',
'5': 'Cute mo dito. Eto yung time na magkakasama kayo ng family mo and suddenly you updated me. Nagulat ako kasi feel ko susubuan mo ako, charr!',
'6': 'Alam ko, wag mo na ako i-judge. Oo na, baliw na baliw ako sa video na ‘to. Ako na yung maswerteng kumag that time, na hindi mo alam tinamaan ako ng kupido mo.',
'7': 'Wala, sinama ko lang talaga ‘to kasi ang cute mo!!',
'8': 'Pasensya na po, medyo stalker mo pa ako nito. Dumaan lang para daanan lahat ng highlights mo.',
'9': 'I was happy this day na we made you happy sa birthday mo, so this was another memorable memory with you.',
'10': 'Sa Vintro ‘to, but I was happy na lagi mo ‘kong inaaya lumabas and mag-café kung saan. And I appreciate the quality time together.',
'11': 'Sensya na, dumagdag pa ‘to — my weakness. Please wag ka po mag-ganto kapag may mga kasama tayo, ang hirap magpigil ng clingy side ko.',
'12': 'Ang black na yogurt WHAHAHA. Tapos nagka-free drinks pa dahil sa dalawang bata na want manood ng movie. Tayo kaya, kailan masusundan?',
'13': 'My first picture sa’yo na na-save ko sa phone ko. Di ko na tanda reason bakit ko sinave sa phone kasi nasa laptop ‘to, pero naalala ko kasi kine-kwento kita kay insan.',
'14': 'Taal — this was the time na nakita ko kung gaano ka mag-pray at naniniwala sa Kanya. Kaya that time, because of you, naniwala na ulit ako sa Kanya.',
'15': '24 Chicken na natuloy pero hindi sa Tamboo kundi sa outlet, kung saan ang green flag.',
'16': 'Ang ating first lakad na malayuan, and my first museum na ikaw ang kasama ko. Medyo natuwa ako sa mga nakita ko and thank you, na-experience ko mga ganitong bagay.',
'17': 'This was my fave photo. Tawagin mo na akong delulu pero ang ganda nito, para tayong magka-RS. Grabe pagka-delulu ko, baka ma-jinx, wag naman sana.',
'18': 'Hehehe sorry na Ten ko, kinupit ko pa ‘to sa IG mo. Nag-SS pa ako kasi naka one-time view lang yung sinend mo sa akin. Cute ng reindeer!',
'19': 'Thank you po, Ten ko, for having you this time. Super pagod ako pero masaya ako kasama ka. And sorry kung napag-antay ka namin ng matagal.',
'20': 'My Valentine’s gift na natanggap ko sa’yo heheh. Yung pic na ‘yan, nasa ID ko pa din, kunti na lang mag-1 year na!',
'21': 'I guess this will be the most memorable photo for me. This time, kinakabahan talaga ako sa isasagot mo, but di mo ko hinayaan ma-feel ‘yon kasi nagbigay ka agad ng sagot. And can’t imagine na papayag ka na manligaw ako, so doon pa lang panalo na ako, charr! But I will stay, Ten ko, even though di ako makakuha ng sagot, kasi I want to stay by your side.',
'22': 'Remember this photo? Ang cute mo mangulit! Sabi ko ay busy sila lahat, pero nagawa mo pa rin. Sige, gagawa na din ako. Maya-maya, like 5 minutes pa lang, tumabi ka na sa akin and we talked a lot. Masaya ako kasi madami akong nalaman sa’yo.',
'23': 'My first sweet photo sa’yo. Siguro kasi super clingy ko na niyan dahil super thankful and happy ako kasi kasama kita sa birthday ko, and I didn’t expect mga pa-surprise mo. So thank you po, Ten ko. I will always be thankful having you, my Ten.',
'24': 'Pussa Café — for me, iniisip ko this is the first date, pero sabi mo kasi dati baka isipin kong date. Well, hindi ka nagkakamali, WHAHAHAH.',
'25': 'Ang ating first photobooth na kabado pa ako niyan kung ano ipo-post ko. Baka kasi mauling ka or isipin mo na chancing.',
'26': 'Family photo chariss lang! But I remember this, kinabahan din ako kasi di ko alam paano kita papakilala. Kasi that time di ko din akalain kasama ko sila sa palengke.',
'27': 'Ughhh my fave food! Sana magawan ulit ako WHAHAHA. Pero seryoso, di na nangbobola, pero promise paiyak na ako noong kinakain ko ‘to pag-uwi kasi ang sarap. Di ko lang siya nakain noong dala mo kasi busog na, pero grabe, nabitin pa ako diyan.',
'28': 'Our hidden café — Efemara. Wala na akong gustong isama diyan kundi ikaw lang. Kaya tara na po, punta na tayo.',
'29': 'Sign na pala ‘to! Ganto din nakikita ko noong kikiss na kita, eme WHAHAHAH. Todo picture ang Ten-ten ko! Nag-enjoy ako sa pagtambay jan. I love you!',

     
    'polaroid': `Happy new year po Ten ko, another year another simbang gabi po ulit kasama ka`,
    
    // Default message generator if no specific note exists
    default: (id) => `A beautiful memory captured in time.\nPhoto #${id}`
};

// Date Configuration
const polaroidDates = {
    'polaroid': 'December 23, 2025',
    
    // You can add more dates here:
   '1': 'September 10, 2025',
'2': 'January 8, 2025',
'3': 'December 27, 2024',
'4': 'March 4, 2025',
'5': 'May 11, 2025',
'6': 'February 24, 2025',
'7': 'September 15, 2025',
'8': 'March 28, 2025',
'9': 'February 17, 2025',
'10': 'December 5, 2025',
'11': 'December 6, 2025',
'12': 'October 17, 2025',
'13': 'December 11, 2024',
'14': 'April 25, 2025',
'15': 'December 23, 2025',
'16': 'October 21, 2025',
'17': 'October 21, 2025',
'18': 'December 25, 2024',
'19': 'November 28, 2025',
'20': 'February 24, 2025',
'21': 'November 11, 2025',
'22': 'February 6, 2025',
'23': 'December 17, 2025',
'24': 'March 28, 2025',
'25': 'March 28, 2025',
'26': 'August 27, 2025',
'27': 'November 7, 2025',
'28': 'November 21, 2025',
'29': 'November 21, 2025',




    
    
    default: '2025'
};

// Helper to get ID from src
function getImageId(src) {
    // Extract filename from path (e.g., "img/5.jpg" -> "5")
    const filename = src.split('/').pop().split('.')[0];
    return filename;
}

// Modal Logic
function openModal(src) {
    const modal = document.getElementById('photo-modal');
    const modalImg = document.getElementById('modal-image');
    const noteText = document.getElementById('modal-note-text');
    const noteDate = document.getElementById('modal-date');
    const container = document.querySelector('.modal-polaroid-container');
    
    if (modal && modalImg) {
        // Reset flip state
        if (container) container.classList.remove('flipped');
        
        // Set Image
        modalImg.src = src;
        
        // Set Note and Date
        const id = getImageId(src);
        const message = polaroidMessages[id] || polaroidMessages['default'](id);
        const date = polaroidDates[id] || polaroidDates['default'];
        
        if (noteText) noteText.textContent = message;
        if (noteDate) noteDate.textContent = date;

        modal.classList.add('active');
        modal.setAttribute('aria-hidden', 'false');
    }
}

function closeModal() {
    const modal = document.getElementById('photo-modal');
    if (modal) {
        modal.classList.remove('active');
        modal.setAttribute('aria-hidden', 'true');
        // Clear src after fade out to prevent flickering next time
        setTimeout(() => {
            const modalImg = document.getElementById('modal-image');
            if (modalImg) modalImg.src = '';
        }, 300);
    }
}

// Event Listeners for Modal
const closeBtn = document.getElementById('close-modal');
if (closeBtn) {
    closeBtn.addEventListener('click', closeModal);
}

// Close on background click (optional but good UX, though user asked for explicit close button)
// User requirement: "Ensure the photo remains visible until the user explicitly clicks the close button"
// So we will NOT close on background click to be strict with requirements.

// Keyboard navigation
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeModal();
    }
});


// Auto-start immediately
isRunning = true;
loop();

// Pre-warm the tunnel so it's not empty
for(let i=0; i<15; i++) {
    const item = new TunnelItem('polaroid');
    item.z = -Math.random() * config.maxDepth;
    items.push(item);
}
