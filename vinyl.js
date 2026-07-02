/* ==========================================================================
   INTERACTIVE LOGIC FOR THE VINYL ROOM
   Manages Turntable Physics, Needle Triggers, Floating Note Particles, and Hearts
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    
    // --- Elements ---
    const audio = document.getElementById('vinyl-audio');
    const albumsGrid = document.getElementById('albumsGrid');
    const albumCards = document.querySelectorAll('.album-card');
    
    // Turntable parts
    const vinylRecord = document.getElementById('vinylRecord');
    const playerSleeve = document.getElementById('playerSleeve');
    const tonearmBody = document.getElementById('tonearmBody');
    const tonearmContainer = document.getElementById('tonearmContainer');
    const needleTipGlow = document.getElementById('needleTipGlow');
    const statusLed = document.getElementById('statusLed');
    const statusValue = document.getElementById('statusValue');
    
    // Info elements
    const playerTrackName = document.getElementById('playerTrackName');
    const playerTrackArtist = document.getElementById('playerTrackArtist');
    const vinylCurrentTime = document.getElementById('vinylCurrentTime');
    const vinylTotalDuration = document.getElementById('vinylTotalDuration');
    const vinylProgressBg = document.getElementById('vinylProgressBg');
    const vinylProgressFill = document.getElementById('vinylProgressFill');
    const vinylInteractionHint = document.getElementById('vinylInteractionHint');
    
    // Cover image tags in turntable
    const sleeveCoverArt = document.getElementById('sleeveCoverArt');
    const sleeveFallbackText = document.getElementById('sleeveFallbackText');
    const vinylLabelArt = document.getElementById('vinylLabelArt');
    
    // Playlist data matching script.js
    const playlist = [
        { 
            title: "You're Gonna Live Forever in Me", 
            artist: "John Mayer", 
            src: "music/song1.mp3", 
            fallback: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3", 
            duration: "3:09",
            cover: "images/girlfriend.jpg"
        },
        { 
            title: "You’re Still The One", 
            artist: "Shania Twain", 
            src: "music/song2.mp3", 
            fallback: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3", 
            duration: "3:20",
            cover: "images/photo11.jpg"
        },
        { 
            title: "Helena", 
            artist: "My Chemical Romance", 
            src: "music/song3.mp3", 
            fallback: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3", 
            duration: "3:29",
            cover: "images/photo5.jpg"
        },
        { 
            title: "Last Night On Earth", 
            artist: "Green Day", 
            src: "music/song4.mp3", 
            fallback: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3", 
            duration: "3:57",
            cover: "images/photo8.jpg"
        },
        { 
            title: "All Of Me", 
            artist: "John Legend", 
            src: "music/song5.mp3", 
            fallback: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3", 
            duration: "05:07",
            cover: "images/photo9.jpg"
        }
    ];

    let currentTrackIndex = 0;
    let isPlaying = false;
    let isNeedleDropped = false;
    let isTransitioning = false; // Prevents click spam during slide/needle transitions
    let particleInterval = null;

    // Set initial volume
    audio.volume = 0.8;

    // --- Floating Heart Background (Reused from index.html) ---
    const heartsContainer = document.getElementById('hearts-container');
    const heartSVGs = [
        `<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>`,
        `<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" style="transform: scale(0.85); transform-origin: center;"/>`
    ];
    
    const heartColors = ['#FF6B8B', '#FF4B72', '#FF85A1', '#FFB3C6', '#D4AF37'];

    function createHeart() {
        if (!heartsContainer) return;

        const heart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        heart.setAttribute('viewBox', '0 0 24 24');
        heart.classList.add('floating-heart');
        
        heart.innerHTML = heartSVGs[Math.floor(Math.random() * heartSVGs.length)];

        const size = Math.floor(Math.random() * 20) + 12;
        heart.style.width = `${size}px`;
        heart.style.height = `${size}px`;
        heart.style.fill = heartColors[Math.floor(Math.random() * heartColors.length)];

        const startX = Math.random() * 100;
        heart.style.left = `${startX}%`;
        
        const duration = (Math.random() * 6) + 7;
        const delay = Math.random() * 2;
        heart.style.animationDuration = `${duration}s`;
        heart.style.animationDelay = `${delay}s`;

        heartsContainer.appendChild(heart);

        setTimeout(() => heart.remove(), 12000);
    }
    
    // Spawn hearts continuously
    setInterval(createHeart, 900);


    // --- Turntable Control Logic ---

    // Initial setup: Slide out the first vinyl record on page load
    setTimeout(() => {
        slideRecordOut(0);
    }, 500);

    // Click handler for album cards
    albumCards.forEach(card => {
        card.addEventListener('click', () => {
            const index = parseInt(card.dataset.index);
            if (index === currentTrackIndex || isTransitioning) return;
            
            selectAlbum(index);
        });
    });

    function selectAlbum(index) {
        isTransitioning = true;
        
        // Remove active class from cards
        albumCards.forEach(c => c.classList.remove('active'));
        albumCards[index].classList.add('active');

        // Check if needle is currently dropped on record
        if (isNeedleDropped) {
            // 1. Lift needle and pause song first
            liftNeedle();
            
            // Wait for needle lift transition to complete (1.2s)
            setTimeout(() => {
                // 2. Slide record back into sleeve
                slideRecordIn(() => {
                    // 3. Swap files
                    currentTrackIndex = index;
                    updateTurntableMetadata(index);
                    
                    // 4. Slide new record out
                    slideRecordOut(index, () => {
                        // 5. Drop needle back down to auto-resume play
                        dropNeedle();
                        isTransitioning = false;
                    });
                });
            }, 1000);
        } else {
            // Just slide record in, update, and slide back out
            slideRecordIn(() => {
                currentTrackIndex = index;
                updateTurntableMetadata(index);
                slideRecordOut(index, () => {
                    isTransitioning = false;
                });
            });
        }
    }

    function slideRecordIn(callback) {
        playerSleeve.classList.remove('active-sleeve');
        vinylRecord.classList.remove('active-record');
        
        // Wait for sliding in animation (800ms)
        setTimeout(() => {
            if (callback) callback();
        }, 850);
    }

    function slideRecordOut(index, callback) {
        const track = playlist[index];

        // Update audio source
        audio.src = track.src;
        audio.load();
        
        // Handle loading/failsafe triggers
        let redirectedToFallback = false;
        const handleAudioError = () => {
            if (!redirectedToFallback) {
                console.log(`Local file ${track.src} missing. Falling back to: ${track.fallback}`);
                audio.src = track.fallback;
                audio.load();
                redirectedToFallback = true;
            }
        };
        audio.addEventListener('error', handleAudioError, { once: true });

        // Trigger slide animations
        playerSleeve.classList.add('active-sleeve');
        vinylRecord.classList.add('active-record');

        // Reset progress bar elements
        vinylProgressFill.style.width = '0%';
        vinylCurrentTime.textContent = '0:00';
        vinylTotalDuration.textContent = track.duration;

        // Wait for sliding out animation (800ms)
        setTimeout(() => {
            audio.removeEventListener('error', handleAudioError);
            if (callback) callback();
        }, 850);
    }

    function updateTurntableMetadata(index) {
        const track = playlist[index];
        
        // Update texts
        playerTrackName.textContent = track.title;
        playerTrackArtist.textContent = track.artist;
        sleeveFallbackText.textContent = track.title;
        
        // Update images with fallsafes
        sleeveCoverArt.style.display = 'block';
        sleeveCoverArt.src = track.cover;
        
        vinylLabelArt.style.display = 'block';
        vinylLabelArt.src = track.cover;
    }

    // --- Needle Swing / Audio play/pause controls ---

    // Clicking the tonearm controls play/pause
    tonearmContainer.addEventListener('click', () => {
        if (isTransitioning) return;
        toggleNeedle();
    });

    // Clicking the vinyl record itself also drops/lifts needle for nice UX
    vinylRecord.addEventListener('click', (e) => {
        // Prevent trigger if they somehow click it when it is still in sleeve
        if (!vinylRecord.classList.contains('active-record') || isTransitioning) return;
        toggleNeedle();
    });

    function toggleNeedle() {
        if (isNeedleDropped) {
            liftNeedle();
        } else {
            dropNeedle();
        }
    }

    function dropNeedle() {
        isNeedleDropped = true;
        isTransitioning = true;
        
        // Rotate tonearm onto the record
        tonearmBody.classList.add('needle-dropped');
        vinylInteractionHint.textContent = "Menurunkan jarum pemutar ke piringan hitam...";
        
        // Wait for needle landing swing animation to finish (1200ms)
        setTimeout(() => {
            if (!isNeedleDropped) {
                // Failsafe in case they quickly clicked lift before timeout finished
                isTransitioning = false;
                return;
            }
            
            // Start spinning vinyl disc
            vinylRecord.classList.add('spinning');
            
            // Play Audio
            audio.play().then(() => {
                isPlaying = true;
                
                // Set status dashboard details
                statusLed.classList.add('active-led');
                statusValue.textContent = "PLAYING";
                vinylInteractionHint.textContent = "Memutar musik... Nikmati lagu cinta kita 💖";
                
                // Start note particle generator
                startNotesSpawner();
                isTransitioning = false;
            }).catch(err => {
                console.log("Audio playback blocked or failed:", err);
                // Pause visual state if play failed
                vinylRecord.classList.remove('spinning');
                statusLed.classList.remove('active-led');
                statusValue.textContent = "STANDBY";
                vinylInteractionHint.textContent = "Gagal memutar audio. Coba klik jarum lagi.";
                isNeedleDropped = false;
                tonearmBody.classList.remove('needle-dropped');
                isTransitioning = false;
            });

        }, 1200);
    }

    function liftNeedle() {
        isNeedleDropped = false;
        isPlaying = false;
        isTransitioning = true;
        
        // Instantly stop audio and spinning
        audio.pause();
        vinylRecord.classList.remove('spinning');
        
        // Return tonearm to rest position
        tonearmBody.classList.remove('needle-dropped');
        
        // Turn off indicator dashboard LED details
        statusLed.classList.remove('active-led');
        statusValue.textContent = "OFF";
        vinylInteractionHint.textContent = "Jarum diangkat. Klik jarum untuk memutar kembali...";
        
        // Clean note particles generator
        stopNotesSpawner();

        // Wait for swing return transition (1200ms)
        setTimeout(() => {
            isTransitioning = false;
        }, 1200);
    }


    // --- Audio Progress bar sync & seeking ---

    audio.addEventListener('loadedmetadata', () => {
        vinylTotalDuration.textContent = formatTime(audio.duration);
    });

    audio.addEventListener('timeupdate', () => {
        if (audio.duration) {
            const progressPercent = (audio.currentTime / audio.duration) * 100;
            vinylProgressFill.style.width = `${progressPercent}%`;
            vinylCurrentTime.textContent = formatTime(audio.currentTime);
        }
    });

    // Auto-advance song when finished
    audio.addEventListener('ended', () => {
        const nextIndex = (currentTrackIndex + 1) % playlist.length;
        selectAlbum(nextIndex);
    });

    function formatTime(secs) {
        const minutes = Math.floor(secs / 60);
        const seconds = Math.floor(secs % 60);
        const formattedSeconds = seconds < 10 ? `0${seconds}` : seconds;
        return `${minutes}:${formattedSeconds}`;
    }

    // Seek track by clicking progress bar (only works when song is active/playing)
    vinylProgressBg.addEventListener('click', (e) => {
        if (!isNeedleDropped || !audio.duration) return;
        
        const rect = vinylProgressBg.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const width = rect.width;
        
        const newTime = (clickX / width) * audio.duration;
        audio.currentTime = newTime;
    });


    // --- Floating Musical Notes Particle Spawner ---

    function startNotesSpawner() {
        if (particleInterval) clearInterval(particleInterval);
        particleInterval = setInterval(spawnNoteParticle, 400);
    }

    function stopNotesSpawner() {
        if (particleInterval) {
            clearInterval(particleInterval);
            particleInterval = null;
        }
    }

    const noteSymbols = ['🎵', '🎶', '♫', '♬', '♩', '💖', '🌸', '✨'];

    function spawnNoteParticle() {
        if (!isPlaying || !needleTipGlow) return;
        
        // Find position of the needle tip to emit particles from
        const glowRect = needleTipGlow.getBoundingClientRect();
        const containerRect = document.querySelector('.turntable-base').getBoundingClientRect();
        
        // Position relative to turntable deck
        const x = glowRect.left - containerRect.left + (glowRect.width / 2);
        const y = glowRect.top - containerRect.top + (glowRect.height / 2);
        
        const particle = document.createElement('div');
        particle.className = 'floating-note-particle';
        particle.textContent = noteSymbols[Math.floor(Math.random() * noteSymbols.length)];
        
        // Random drift direction coordinates
        const dx = (Math.random() * 80 - 40); // left/right drift
        const dy = -(Math.random() * 100 + 60); // upward rise drift
        const rot = (Math.random() * 90 - 45); // rotation drift
        
        // Set CSS variables for rise animation keyframes
        particle.style.setProperty('--dx', `${dx}px`);
        particle.style.setProperty('--dy', `${dy}px`);
        particle.style.setProperty('--rot', `${rot}deg`);
        
        // Place particle right at needle tip
        particle.style.left = `${x}px`;
        particle.style.top = `${y}px`;
        particle.style.position = 'absolute';
        
        document.querySelector('.turntable-base').appendChild(particle);
        
        // Auto-remove after animation completes
        setTimeout(() => particle.remove(), 2400);
    }

});
