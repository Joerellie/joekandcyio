/**
 * LDR Photobooth JavaScript Logic
 * Handles camera access, 3x capture sequence, canvas frame generation, and backend syncing.
 */

document.addEventListener('DOMContentLoaded', () => {
    // STATE VARIABLES
    let selectedIdentity = localStorage.getItem('ldr_pb_identity') || '';
    let photos = [];
    let activeStream = null;
    let selectedFrame = 'hearts';
    let isServerOnline = false;
    const API_URL = 'photobooth-api.php';

    // DOM ELEMENTS
    const connectionBadge = document.getElementById('connectionBadge');
    const connectionBadgeText = document.getElementById('connectionBadgeText');
    
    // Steps
    const stepIdentity = document.getElementById('stepIdentity');
    const stepCamera = document.getElementById('stepCamera');
    const stepFrameSelect = document.getElementById('stepFrameSelect');

    // Identity Select Buttons
    const btnJoek = document.getElementById('identityJoek');
    const btnCyio = document.getElementById('identityCyio');

    // Camera Page Elements
    const video = document.getElementById('webcam');
    const btnStartCapture = document.getElementById('btnStartCapture');
    const btnChangeIdentity = document.getElementById('btnChangeIdentity');
    const countdownOverlay = document.getElementById('countdownOverlay');
    const flashOverlay = document.getElementById('flashOverlay');
    const cameraStatusText = document.getElementById('cameraStatusText');

    // Take Indicators & Sidebar
    const takeDots = [
        document.getElementById('takeDot1'),
        document.getElementById('takeDot2'),
        document.getElementById('takeDot3')
    ];
    const snapBoxes = [
        document.getElementById('snapBox1'),
        document.getElementById('snapBox2'),
        document.getElementById('snapBox3')
    ];

    // Frame Selection Page
    const canvas = document.getElementById('photoboothCanvas');
    const outputImage = document.getElementById('stripOutputImage');
    const frameCards = document.querySelectorAll('.frame-card');
    const captionInput = document.getElementById('photoCaption');
    const charCountText = document.getElementById('charCount');
    const btnSaveToAlbum = document.getElementById('btnSaveToAlbum');
    const btnRetake = document.getElementById('btnRetake');

    // Modal
    const successModal = document.getElementById('successModal');
    const successModalMessage = document.getElementById('successModalMessage');
    const btnModalClose = document.getElementById('btnModalClose');

    // INITIALIZATION
    checkServerConnection();
    setupEventListeners();
    initializeFloatingHearts();

    // 1. CONNECTION CHECKER
    async function checkServerConnection() {
        try {
            // Ping the API to see if it responds
            const response = await fetch(API_URL, { method: 'GET' });
            if (response.ok) {
                isServerOnline = true;
                connectionBadge.className = 'connection-badge online-mode';
                connectionBadgeText.textContent = 'Terhubung ke Server LDR (XAMPP)';
                console.log('API Server detected and active.');
            } else {
                setDemoModeBadge();
            }
        } catch (error) {
            console.warn('API Server unreachable. Falling back to Local Demo Mode.', error);
            setDemoModeBadge();
        }
    }

    function setDemoModeBadge() {
        isServerOnline = false;
        connectionBadge.className = 'connection-badge offline-mode';
        connectionBadgeText.textContent = 'Mode Demo (Lokal) - Disimpan di Browser Ini';
    }

    // 2. SETUP EVENT LISTENERS
    function setupEventListeners() {
        // Identity Choices
        btnJoek.addEventListener('click', () => selectIdentity('Joek'));
        btnCyio.addEventListener('click', () => selectIdentity('Cyio'));

        // Camera Controls
        btnStartCapture.addEventListener('click', startCaptureSequence);
        btnChangeIdentity.addEventListener('click', () => {
            stopCamera();
            showStep(stepIdentity);
        });

        // Frame Choices
        frameCards.forEach(card => {
            card.addEventListener('click', () => {
                frameCards.forEach(c => c.classList.remove('active'));
                card.classList.add('active');
                selectedFrame = card.getAttribute('data-frame');
                drawPhotoboothStrip();
            });
        });

        // Caption Input character tracker
        captionInput.addEventListener('input', (e) => {
            const count = e.target.value.length;
            charCountText.textContent = `${count} / 150`;
            drawPhotoboothStrip(); // Redraw with live text
        });

        // Save & Retake Actions
        btnSaveToAlbum.addEventListener('click', savePhotoboothStrip);
        btnRetake.addEventListener('click', () => {
            photos = [];
            resetCameraProgress();
            showStep(stepCamera);
            startCamera();
        });

        // Success Modal Close
        btnModalClose.addEventListener('click', () => {
            successModal.classList.remove('active');
            // Go back to identity selection to start fresh
            showStep(stepIdentity);
        });
    }

    // 3. STEP TRANSITION SYSTEM
    function showStep(targetStep) {
        // Hide all steps
        stepIdentity.classList.remove('active');
        stepCamera.classList.remove('active');
        stepFrameSelect.classList.remove('active');
        
        // Show target step
        targetStep.classList.add('active');
    }

    function selectIdentity(name) {
        selectedIdentity = name;
        localStorage.setItem('ldr_pb_identity', name);
        showStep(stepCamera);
        startCamera();
    }

    // 4. WEBCAM INTERACTION SYSTEM
    async function startCamera() {
        cameraStatusText.textContent = 'Menghubungkan kamera...';
        btnStartCapture.disabled = true;

        const constraints = {
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 },
                facingMode: 'user'
            },
            audio: false
        };

        try {
            if (activeStream) {
                stopCamera();
            }

            activeStream = await navigator.mediaDevices.getUserMedia(constraints);
            video.srcObject = activeStream;
            
            // Wait for video metadata to load and play
            video.onloadedmetadata = () => {
                video.play();
                cameraStatusText.textContent = 'Kamera Aktif';
                btnStartCapture.disabled = false;
            };
        } catch (error) {
            console.error('Error accessing webcam:', error);
            cameraStatusText.textContent = 'Akses Kamera Ditolak';
            alert('Gagal mengakses kamera. Silakan periksa apakah browser Anda memiliki izin untuk menggunakan kamera.');
        }
    }

    function stopCamera() {
        if (activeStream) {
            activeStream.getTracks().forEach(track => track.stop());
            activeStream = null;
        }
        video.srcObject = null;
    }

    // 5. PHOTO CAPTURING SEQUENCER
    function resetCameraProgress() {
        takeDots.forEach(dot => dot.className = 'take-dot');
        takeDots[0].classList.add('active');
        snapBoxes.forEach((box, i) => {
            box.innerHTML = `<div class="snap-placeholder">Foto ${i+1}</div>`;
        });
    }

    async function startCaptureSequence() {
        btnStartCapture.disabled = true;
        btnChangeIdentity.disabled = true;
        photos = [];
        resetCameraProgress();

        // 3 consecutive takes with 3s countdown each
        for (let i = 0; i < 3; i++) {
            // Update active indicators
            takeDots.forEach(d => d.classList.remove('active'));
            takeDots[i].classList.add('active');

            // Countdown sequence
            await runCountdown(3);

            // Snapping!
            triggerFlash();
            captureSnap(i);

            takeDots[i].classList.remove('active');
            takeDots[i].classList.add('completed');

            // Wait 2 seconds between takes to let the user reposition, except for the last one
            if (i < 2) {
                cameraStatusText.textContent = 'Bersiap untuk pose berikutnya...';
                await sleep(2000);
            }
        }

        cameraStatusText.textContent = 'Selesai mengambil foto!';
        await sleep(1000);
        
        // Cleanup and transition
        stopCamera();
        showStep(stepFrameSelect);
        captionInput.value = ''; // Reset caption
        charCountText.textContent = '0 / 150';
        drawPhotoboothStrip();
        
        btnStartCapture.disabled = false;
        btnChangeIdentity.disabled = false;
    }

    function runCountdown(seconds) {
        return new Promise((resolve) => {
            countdownOverlay.style.display = 'flex';
            countdownOverlay.classList.add('animate');
            let current = seconds;
            countdownOverlay.textContent = current;

            const timer = setInterval(() => {
                current--;
                if (current > 0) {
                    countdownOverlay.textContent = current;
                } else if (current === 0) {
                    countdownOverlay.textContent = 'SMILE! 📸';
                } else {
                    clearInterval(timer);
                    countdownOverlay.style.display = 'none';
                    countdownOverlay.classList.remove('animate');
                    resolve();
                }
            }, 1000);
        });
    }

    function triggerFlash() {
        flashOverlay.classList.add('active');
        // Play shutter sound if possible
        try {
            const context = new (window.AudioContext || window.webkitAudioContext)();
            const osc = context.createOscillator();
            const gain = context.createGain();
            osc.connect(gain);
            gain.connect(context.destination);
            osc.frequency.setValueAtTime(800, context.currentTime);
            osc.frequency.exponentialRampToValueAtTime(150, context.currentTime + 0.15);
            gain.gain.setValueAtTime(0.3, context.currentTime);
            gain.gain.linearRampToValueAtTime(0.01, context.currentTime + 0.15);
            osc.start();
            osc.stop(context.currentTime + 0.15);
        } catch (e) {
            console.log('Audio synthesiser not supported or blocked by user gesture.');
        }

        setTimeout(() => {
            flashOverlay.classList.remove('active');
        }, 400);
    }

    function captureSnap(index) {
        // Create matching temporary canvas
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = 640;
        tempCanvas.height = 480;
        const tempCtx = tempCanvas.getContext('2d');

        // Apply mirror effect to the captured image
        tempCtx.translate(640, 0);
        tempCtx.scale(-1, 1);
        
        // Draw video frame to temp canvas
        tempCtx.drawImage(video, 0, 0, 640, 480);

        // Crop the center 4:3 area as a square (since webcam is wide 4:3, we crop center to make a square photo)
        const squareCanvas = document.createElement('canvas');
        squareCanvas.width = 450;
        squareCanvas.height = 450;
        const sqCtx = squareCanvas.getContext('2d');

        // Crop center
        // Source X = (640 - 480) / 2 = 80
        // Source Y = 0
        // Source W = 480, H = 480
        sqCtx.drawImage(tempCanvas, 80, 0, 480, 480, 0, 0, 450, 450);

        const dataUrl = squareCanvas.toDataURL('image/png');
        photos.push(dataUrl);

        // Display in sidebar
        const snapBox = snapBoxes[index];
        snapBox.innerHTML = '';
        const img = document.createElement('img');
        img.src = dataUrl;
        img.style.transform = 'scaleX(1)'; // It is already mirrored by canvas draw, so output normal
        snapBox.appendChild(img);
    }

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // 6. CANVAS COMPOSITION & RENDER
    function drawPhotoboothStrip() {
        if (photos.length < 3) return;

        const ctx = canvas.getContext('2d');
        const width = canvas.width;    // 400px
        const height = canvas.height;  // 1210px

        // Clear canvas
        ctx.clearRect(0, 0, width, height);

        // Draw background base color based on selected frame
        let frameColor = '#FFFFFF';
        if (selectedFrame === 'hearts') {
            frameColor = '#FFF0F2';
        } else if (selectedFrame === 'retro') {
            frameColor = '#1A1A1A';
        } else if (selectedFrame === 'cosmic') {
            frameColor = '#13113C';
        } else if (selectedFrame === 'dino') {
            frameColor = '#FFEAD2';
        }

        ctx.fillStyle = frameColor;
        ctx.fillRect(0, 0, width, height);

        // Draw frame specific graphics
        if (selectedFrame === 'hearts') {
            drawHeartsFrameBackground(ctx, width, height);
        } else if (selectedFrame === 'retro') {
            drawRetroFrameBackground(ctx, width, height);
        } else if (selectedFrame === 'cosmic') {
            drawCosmicFrameBackground(ctx, width, height);
        } else if (selectedFrame === 'dino') {
            drawDinoFrameBackground(ctx, width, height);
        }

        // Draw the 3 photos
        // Size: 340px x 340px (Square)
        // Paddings: top=40px, sides=30px, spacing=25px
        // Math check:
        // top space = 40
        // Photo 1 = y:40, h:340
        // Space 1 = 25
        // Photo 2 = y:405, h:340
        // Space 2 = 25
        // Photo 3 = y:770, h:340
        // Total photo occupied height = 770 + 340 = 1110px.
        // Bottom margin left = 1210 - 1110 = 100px.
        // Perfect for custom handwriting footer!
        
        let loadedCount = 0;
        const images = [];

        for (let i = 0; i < 3; i++) {
            const img = new Image();
            img.src = photos[i];
            images.push(img);

            img.onload = () => {
                loadedCount++;
                if (loadedCount === 3) {
                    renderPhotosAndText();
                }
            };
        }

        function renderPhotosAndText() {
            const photoWidth = 340;
            const photoHeight = 340;
            const startX = 30;
            const startY = 40;
            const spacing = 25;

            for (let i = 0; i < 3; i++) {
                const drawY = startY + i * (photoHeight + spacing);
                
                // Draw drop shadow for photo slot (for premium look)
                if (selectedFrame !== 'retro') {
                    ctx.save();
                    ctx.shadowColor = 'rgba(74, 46, 53, 0.08)';
                    ctx.shadowBlur = 10;
                    ctx.shadowOffsetY = 4;
                    ctx.fillStyle = '#FFF';
                    ctx.fillRect(startX, drawY, photoWidth, photoHeight);
                    ctx.restore();
                } else {
                    // Retro gets thin crisp white film border
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(startX - 2, drawY - 2, photoWidth + 4, photoHeight + 4);
                }

                // Draw photo
                ctx.drawImage(images[i], startX, drawY, photoWidth, photoHeight);
            }

            // Draw Footer branding & Text
            const textY = 1145;
            
            // Set text style depending on theme
            let titleColor = '#4A2E35';
            let subtitleColor = '#8A6E75';
            if (selectedFrame === 'retro') {
                titleColor = '#FFFFFF';
                subtitleColor = '#A0A0A0';
            } else if (selectedFrame === 'cosmic') {
                titleColor = '#F5F3FF';
                subtitleColor = '#A78BFA';
            }

            // Identity indicator name
            ctx.fillStyle = titleColor;
            ctx.font = "bold 14px 'Montserrat', sans-serif";
            ctx.textAlign = 'center';
            const identityLabel = selectedIdentity === 'Joek' ? 'Joek ❤️' : 'Cyio 💖';
            ctx.fillText(identityLabel, width / 2, textY);

            // Date
            ctx.fillStyle = subtitleColor;
            ctx.font = "500 10px 'Montserrat', sans-serif";
            const dateStr = getCurrentDateString();
            ctx.fillText(dateStr, width / 2, textY + 18);

            // Custom Caption at bottom center (handwriting style)
            const userCaption = captionInput.value.trim();
            if (userCaption) {
                ctx.fillStyle = selectedFrame === 'retro' ? '#FF6B8B' : '#FF4B72';
                // Use imported hand-written google fonts
                ctx.font = "600 24px 'Dancing Script', cursive";
                
                // Write caption wrapping safely
                wrapText(ctx, `“${userCaption}”`, width / 2, 1195, 340, 24);
            }

            // Convert canvas rendering to display image src
            outputImage.src = canvas.toDataURL('image/png');
        }
    }

    // 7. DECORATIVE FRAME RENDERING COMMANDS
    function drawHeartsFrameBackground(ctx, w, h) {
        // Draw tiny pink hearts at the borders
        ctx.fillStyle = '#FFA3B5';
        drawHeart(ctx, 15, 15, 12, 12, '#FFB3C6');
        drawHeart(ctx, 370, 15, 12, 12, '#FFB3C6');
        drawHeart(ctx, 10, h - 25, 15, 15, '#FF8FA3');
        drawHeart(ctx, 375, h - 25, 15, 15, '#FF8FA3');
        drawHeart(ctx, 120, h - 85, 10, 10, '#FFA3B5');
        drawHeart(ctx, 270, h - 85, 10, 10, '#FFA3B5');

        // Sparkly stars
        drawStar(ctx, 350, 400, 4, 8, 3, '#FFF');
        drawStar(ctx, 40, 750, 4, 8, 3, '#FFF');
    }

    function drawRetroFrameBackground(ctx, w, h) {
        // Draw negative film roll side holes
        ctx.fillStyle = '#111111';
        ctx.fillRect(0, 0, 15, h);
        ctx.fillRect(w - 15, 0, 15, h);

        ctx.fillStyle = '#333333';
        // Side hole punch patterns
        for (let y = 15; y < h; y += 40) {
            ctx.fillRect(4, y, 7, 12);
            ctx.fillRect(w - 11, y, 7, 12);
        }

        // Film labeling text
        ctx.fillStyle = '#555555';
        ctx.font = "700 8px 'Montserrat', sans-serif";
        ctx.save();
        ctx.translate(22, 100);
        ctx.rotate(Math.PI / 2);
        ctx.fillText('LDR FILM ROLL 400', 0, 0);
        ctx.restore();

        ctx.save();
        ctx.translate(w - 22, 900);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText('KODAK LOVE 400', 0, 0);
        ctx.restore();
    }

    function drawCosmicFrameBackground(ctx, w, h) {
        // Draw a dark starry cosmic gradient
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#100E2F');
        grad.addColorStop(0.5, '#1C194D');
        grad.addColorStop(1, '#0C0A22');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Draw twinkling stars
        drawStar(ctx, 50, 80, 4, 6, 2, '#FFECEF');
        drawStar(ctx, 350, 120, 4, 8, 3, '#FFE66D');
        drawStar(ctx, 30, 420, 5, 8, 3, '#FFF');
        drawStar(ctx, 360, 780, 4, 6, 2, '#E3E0F3');
        drawStar(ctx, 50, 1050, 4, 10, 3, '#FFECEF');

        // Draw a small cute crescent moon
        ctx.fillStyle = '#FFE66D';
        ctx.beginPath();
        ctx.arc(360, 60, 12, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = grad; // Crop it out to make crescent
        ctx.beginPath();
        ctx.arc(354, 57, 12, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawDinoFrameBackground(ctx, w, h) {
        // Draw dinosaur outlines, peaches, leaves
        ctx.fillStyle = '#FFE0B2';
        
        // Draw a tiny cute leaf at top
        ctx.fillStyle = '#81C784';
        ctx.beginPath();
        ctx.ellipse(360, 25, 8, 4, Math.PI / 4, 0, Math.PI * 2);
        ctx.ellipse(365, 20, 6, 3, -Math.PI / 4, 0, Math.PI * 2);
        ctx.fill();

        // Draw a tiny orange peach
        ctx.fillStyle = '#FF8A65';
        ctx.beginPath();
        ctx.arc(45, 1070, 7, 0, Math.PI * 2);
        ctx.arc(52, 1070, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#81C784';
        ctx.beginPath();
        ctx.ellipse(48, 1062, 3, 2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Draw dinosaur footprint or dinosaur symbol
        ctx.fillStyle = '#FFB74D';
        // Left foot print
        ctx.beginPath();
        ctx.arc(30, 410, 4, 0, Math.PI * 2);
        ctx.arc(40, 410, 4, 0, Math.PI * 2);
        ctx.arc(35, 416, 6, 0, Math.PI * 2);
        ctx.fill();

        // Right foot print
        ctx.beginPath();
        ctx.arc(360, 760, 4, 0, Math.PI * 2);
        ctx.arc(370, 760, 4, 0, Math.PI * 2);
        ctx.arc(365, 766, 6, 0, Math.PI * 2);
        ctx.fill();
    }

    // HELPER CANVAS SHAPE DRAWING METHODS
    function drawHeart(ctx, x, y, width, height, color) {
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y + height / 4);
        ctx.quadraticCurveTo(x, y, x + width / 4, y);
        ctx.quadraticCurveTo(x + width / 2, y, x + width / 2, y + height / 4);
        ctx.quadraticCurveTo(x + width / 2, y, x + width * 3/4, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + height / 4);
        ctx.quadraticCurveTo(x + width, y + height / 2, x + width * 3/4, y + height * 3/4);
        ctx.lineTo(x + width / 2, y + height);
        ctx.lineTo(x + width / 4, y + height * 3/4);
        ctx.quadraticCurveTo(x, y + height / 2, x, y + height / 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function drawStar(ctx, cx, cy, spikes, outerRadius, innerRadius, color) {
        let rot = Math.PI / 2 * 3;
        let x = cx;
        let y = cy;
        let step = Math.PI / spikes;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy - outerRadius);
        for (let i = 0; i < spikes; i++) {
            x = cx + Math.cos(rot) * outerRadius;
            y = cy + Math.sin(rot) * outerRadius;
            ctx.lineTo(x, y);
            rot += step;

            x = cx + Math.cos(rot) * innerRadius;
            y = cy + Math.sin(rot) * innerRadius;
            ctx.lineTo(x, y);
            rot += step;
        }
        ctx.lineTo(cx, cy - outerRadius);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();
    }

    function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
        const words = text.split(' ');
        let line = '';
        let currentY = y;
        
        for (let n = 0; n < words.length; n++) {
            let testLine = line + words[n] + ' ';
            let metrics = ctx.measureText(testLine);
            let testWidth = metrics.width;
            
            if (testWidth > maxWidth && n > 0) {
                ctx.fillText(line, x, currentY);
                line = words[n] + ' ';
                currentY += lineHeight;
            } else {
                line = testLine;
            }
        }
        ctx.fillText(line, x, currentY);
    }

    function getCurrentDateString() {
        const date = new Date();
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
    }

    // 8. FILE SAVE & UPLOAD HANDLER
    async function savePhotoboothStrip() {
        btnSaveToAlbum.disabled = true;
        const originalText = btnSaveToAlbum.innerHTML;
        btnSaveToAlbum.innerHTML = '<span class="btn-icon">⏳</span> Menyimpan...';

        const finalImageBase64 = canvas.toDataURL('image/png');
        const captionText = captionInput.value.trim();

        const payload = {
            image: finalImageBase64,
            author: selectedIdentity,
            caption: captionText
        };

        if (isServerOnline) {
            // ONLINE FLOW: Upload to PHP server
            try {
                const response = await fetch(API_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                });

                const result = await response.json();
                if (result.success) {
                    successModalMessage.textContent = 'Foto photobooth-mu sudah berhasil disimpan ke server LDR! Sekarang pacarmu bisa melihat hasil posermu di Galeri Bersama.';
                    successModal.classList.add('active');
                } else {
                    alert('Gagal menyimpan foto: ' + result.message);
                }
            } catch (error) {
                console.error('Error uploading image to server:', error);
                alert('Terjadi kesalahan saat mengupload gambar ke server. Menyimpan di database browser sebagai cadangan.');
                saveToLocalStorageFallback(payload);
            }
        } else {
            // OFFLINE FLOW: Save to LocalStorage fallback
            saveToLocalStorageFallback(payload);
        }

        btnSaveToAlbum.innerHTML = originalText;
        btnSaveToAlbum.disabled = false;
    }

    function saveToLocalStorageFallback(payload) {
        try {
            const localDbKey = 'ldr_pb_local_gallery';
            let gallery = JSON.parse(localStorage.getItem(localDbKey)) || [];
            
            // Format nice human readable timestamp
            const date = new Date();
            const dateStr = getCurrentDateString() + ` ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} WIB`;
            
            const newItem = {
                id: 'pb_local_' + Date.now(),
                filename: payload.image, // Save dataURL directly as image source
                author: payload.author,
                caption: payload.caption,
                timestamp: Math.floor(Date.now() / 1000),
                date: dateStr,
                isLocalFallback: true
            };
            
            gallery.unshift(newItem); // prepend
            localStorage.setItem(localDbKey, JSON.stringify(gallery));
            
            successModalMessage.textContent = 'Mode Demo (Offline): Foto photobooth disimpan secara lokal di browser ini saja. Gunakan server XAMPP/PHP untuk bisa membagikan dengan pacar!';
            successModal.classList.add('active');
        } catch (e) {
            console.error('Local Storage quota exceeded:', e);
            alert('Penyimpanan lokal penuh! Tidak dapat menyimpan foto di browser ini. Silakan bersihkan data browser atau gunakan server PHP.');
        }
    }

    // 9. AESTHETICS: FLOATING HEARTS GENERATOR
    function initializeFloatingHearts() {
        const container = document.getElementById('hearts-container');
        if (!container) return;
        
        // Re-use floating hearts from index.html if possible or generate new ones dynamically
        setInterval(() => {
            const heart = document.createElement('div');
            heart.innerHTML = '❤️';
            heart.style.position = 'absolute';
            heart.style.bottom = '-20px';
            heart.style.left = Math.random() * 100 + 'vw';
            heart.style.fontSize = Math.random() * 15 + 10 + 'px';
            heart.style.opacity = Math.random() * 0.4 + 0.2;
            heart.style.pointerEvents = 'none';
            heart.style.transform = 'translateY(0)';
            
            // Add custom dynamic floating transitions
            const duration = Math.random() * 6 + 6; // 6s - 12s
            heart.style.transition = `transform ${duration}s linear, opacity ${duration}s ease`;
            container.appendChild(heart);
            
            // Trigger animation in next frame
            requestAnimationFrame(() => {
                heart.style.transform = `translateY(-105vh) rotate(${Math.random() * 360}deg)`;
                heart.style.opacity = '0';
            });
            
            // Cleanup
            setTimeout(() => {
                heart.remove();
            }, duration * 1000);
        }, 1200);
    }
});
