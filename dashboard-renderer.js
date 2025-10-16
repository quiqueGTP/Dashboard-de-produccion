// dashboard-renderer.js

const PLAN_KEY = 'productionPlanData'; // Plan Maestro
const PROGRESS_KEY = 'productionProgressState'; // Progreso de Tiempo

// Variables de estado global
let productionPlan = null;
let currentShotIndex = 0;
let shots = null; // Inicializado en null para seguridad
let currentShotTimer = null;
let currentShotStartTime = 0; 
let totalTimeAdjustment = 0; 
let successSoundElement = null; 
let upcomingContainer = null; 
let draggedItem = null; 

// =========================================================================
// FUNCIONES DE PERSISTENCIA
// =========================================================================

function savePlanToLocal(plan) {
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
}

function persistProgress() {
    const progressState = {
        currentShotIndex: currentShotIndex,
        totalTimeAdjustment: totalTimeAdjustment,
        sessionStartTime: Date.now() - (Date.now() - currentShotStartTime) 
    };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progressState));
}

function persistStateAndSavePlan() {
    productionPlan.shots = shots;
    savePlanToLocal(productionPlan);
}

// =========================================================================
// DRAG AND DROP & FUNCIONES DE TIEMPO
// =========================================================================

function rebuildShotsArrayFromDOM() {
    const shotsBefore = shots.slice(0, currentShotIndex + 1);
    const shotsAfter = [];
    const currentOrderElements = upcomingContainer.querySelectorAll('.next-shot-card');
    
    currentOrderElements.forEach(card => {
        const shotId = card.dataset.shotId;
        const shotObj = shots.find(s => s.id == shotId || s.id === 'BREAK'); 
        if (shotObj) {
            shotsAfter.push(shotObj);
        }
    });
    shots = [...shotsBefore, ...shotsAfter];
}

function addDragListeners(card) {
    card.addEventListener('dragstart', (e) => {
        draggedItem = card;
        e.dataTransfer.setData('text/plain', card.dataset.shotId);
        setTimeout(() => card.classList.add('dragging'), 0);
    });

    card.addEventListener('dragend', () => {
        setTimeout(() => {
            card.classList.remove('dragging');
            draggedItem = null;
            rebuildShotsArrayFromDOM();
            persistStateAndSavePlan();
            updateUpcomingShots(currentShotIndex);
        }, 0);
    });

    card.addEventListener('dragover', (e) => {
        e.preventDefault(); 
        if (card !== draggedItem && draggedItem) {
             card.classList.add('active-drop');
        }
    });

    card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('active-drop');
        
        if (card !== draggedItem && draggedItem) {
            const dropTarget = card.nextSibling === draggedItem ? card : card.nextSibling;
            upcomingContainer.insertBefore(draggedItem, dropTarget);
        }
    });
}

function updateCurrentTime() {
    document.getElementById('current-time').textContent = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function updateWrapTime(adjustmentMinutes) {
    totalTimeAdjustment += adjustmentMinutes;
    
    let remainingDurationMinutes = 0;
    for(let i = currentShotIndex; i < shots.length; i++) {
        const d = parseInt(shots[i].duration || 0, 10);
        remainingDurationMinutes += Number.isFinite(d) ? d : 0;
    }
    
    let adjustedRemainingMs = (remainingDurationMinutes * 60 * 1000) + (totalTimeAdjustment * 60 * 1000);
    let wrapTime = new Date(Date.now() + adjustedRemainingMs);

    document.getElementById('wrap-time-display').innerHTML = 
        `WRAP Estimado: <strong>${wrapTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}</strong>`;
}

function startShotTimer() {
    if (currentShotTimer) clearInterval(currentShotTimer);
    if (currentShotIndex >= shots.length) return;

    const currentShot = shots[currentShotIndex];
    const assignedDurationMs = parseInt(currentShot.duration, 10) * 60 * 1000 || 0;
    
    const idealEndTime = new Date(currentShotStartTime + assignedDurationMs);
    document.getElementById('ideal-end-time').textContent = 
        idealEndTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    currentShotTimer = setInterval(() => {
        const elapsedTimeMs = Date.now() - currentShotStartTime;
        const remainingTimeMs = assignedDurationMs - elapsedTimeMs;
        
        const seconds = Math.abs(Math.floor((remainingTimeMs / 1000) % 60));
        const minutes = Math.abs(Math.floor((remainingTimeMs / (1000 * 60)) % 60));
        
        let display = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        
        const timerDisplay = document.getElementById('countdown-timer');
        timerDisplay.classList.remove('warning', 'danger');

        if (remainingTimeMs >= 0) {
            timerDisplay.textContent = display;
        } else {
            timerDisplay.textContent = `+${display}`;
            if (Math.abs(remainingTimeMs) > 10 * 60 * 1000) { 
                timerDisplay.classList.add('danger');
            } else {
                timerDisplay.classList.add('warning');
            }
        }

    }, 1000);
}

function handleShotCompletion() {
    const actualFinishTime = Date.now();
    
    if (currentShotIndex >= shots.length) return;

    const assignedDurationMs = parseInt(shots[currentShotIndex].duration, 10) * 60 * 1000 || 0;
    const actualDurationMs = actualFinishTime - currentShotStartTime;
    
    const timeDeviationMs = actualDurationMs - assignedDurationMs;
    const timeDeviationMinutes = Math.round(timeDeviationMs / (60 * 1000));

    updateWrapTime(timeDeviationMinutes);

    if (successSoundElement) {
        successSoundElement.currentTime = 0; 
        successSoundElement.play().catch(e => console.log("Error playing sound:", e));
    }
    
    currentShotIndex++;
    advanceToNextShot();
}

function handleSkipShot() {
    if (currentShotIndex >= shots.length) return;

    const skippedShot = shots[currentShotIndex];
    shots.splice(currentShotIndex, 1);
    shots.push(skippedShot);

    advanceToNextShot();
}

function advanceToNextShot() {
    if (currentShotIndex < shots.length) {
        currentShotStartTime = Date.now(); 
        loadShot(currentShotIndex);
        startShotTimer(); 
    } else {
        loadShot(currentShotIndex);
        clearInterval(currentShotTimer);
        document.getElementById('complete-shot-btn').disabled = true;
        document.getElementById('skip-shot-btn').disabled = true;
        localStorage.removeItem(PROGRESS_KEY); 
    }
    
    persistProgress(); 
    persistStateAndSavePlan(); 
}

function loadShot(index) {
    if (index >= shots.length) {
        document.getElementById('shot-title').textContent = "FIN DEL RODAJEE 🎉";
        document.getElementById('countdown-timer').textContent = "¡WRAP!";
        document.getElementById('complete-shot-btn').disabled = true;
        document.getElementById('skip-shot-btn').disabled = true;
        return;
    }
    
    const shot = shots[index];
    const isBreak = shot.type === 'break';
    
    // **ACTUALIZADO: Lógica para Modelo/Acción**
    document.getElementById('shot-title').textContent = isBreak ? `BREAK: ${shot.name.toUpperCase()}` : `TOMA #${shot.id}`;
    document.getElementById('assigned-duration').textContent = `${shot.duration} min ${isBreak ? '(PAUSA)' : ''}`;
    
    document.getElementById('current-shot-model').textContent = isBreak ? '— Sin Talento —' : (shot.model || 'N/A'); // MODELO
    document.getElementById('current-shot-action').textContent = isBreak ? '— Pausa —' : (shot.action || 'N/A'); // ACCIÓN
    
    document.getElementById('current-shot-props').textContent = isBreak ? '— Descanso —' : (shot.props || 'N/A');
    document.getElementById('current-shot-camera').textContent = isBreak ? '— Pausa —' : (shot.camera || 'N/A');
    
    // Cambios visuales para Breaks
    document.getElementById('shot-title').style.color = isBreak ? '#f39c12' : 'white'; 
    document.getElementById('complete-shot-btn').textContent = isBreak ? `✅ FIN DE PAUSA: ${shot.name.toUpperCase()} ▶️` : '✅ TOMA COMPLETA / SIGUIENTE ▶️';
    
    const imageElement = document.getElementById('current-shot-image');
    if (shot.imageRef && !isBreak) { // Solo mostrar imagen si no es break
        imageElement.src = shot.imageRef; 
        imageElement.style.display = 'block';
    } else {
        imageElement.style.display = 'none';
        imageElement.src = '';
    }

    updateUpcomingShots(index);
}

function updateUpcomingShots(currentIndex) {
    upcomingContainer.innerHTML = '';
    
    for (let i = currentIndex + 1; i < shots.length; i++) {
        const nextShot = shots[i];
        const card = document.createElement('div');
        card.className = 'next-shot-card';
        
        card.dataset.shotId = nextShot.id; 
        card.draggable = true; 
        
        if (nextShot.type === 'break') {
             card.innerHTML = `
                <strong style="color: #f39c12;">BREAK: ${nextShot.name}</strong><br>
                <small>${nextShot.duration} min</small>
            `;
        } else {
             card.innerHTML = `
                <strong>Toma #${nextShot.id}</strong><br>
                <small>Modelo: ${nextShot.model || 'N/A'} | Acción: ${nextShot.action || 'N/A'}</small>
            `;
        }
       
        addDragListeners(card); 
        upcomingContainer.appendChild(card);
    }
}

// =========================================================================
// INICIO DEL DASHBOARD
// =========================================================================

document.addEventListener('DOMContentLoaded', () => {
    upcomingContainer = document.getElementById('upcoming-shots-container');
    successSoundElement = document.getElementById('success-sound');

    // 1. Carga el plan maestro (desde localStorage)
    const loadedPlan = localStorage.getItem(PLAN_KEY);
    if (!loadedPlan) {
        alert('ERROR: No se encontró un plan guardado. Vuelva a la pantalla de planificación.');
        window.location.href = 'index.html';
        return;
    }
    
    productionPlan = JSON.parse(loadedPlan);
    shots = productionPlan.shots;

    // 2. CARGA DEL PROGRESO 
    const loadedProgress = localStorage.getItem(PROGRESS_KEY);
    if (loadedProgress) {
        const progress = JSON.parse(loadedProgress);
        
        currentShotIndex = progress.currentShotIndex;
        totalTimeAdjustment = progress.totalTimeAdjustment;
        
        const elapsedTime = Date.now() - progress.sessionStartTime; 
        currentShotStartTime = Date.now() - elapsedTime;

    } else {
        // Estado de inicio: Primer inicio o después de un Reinicio de Progreso
        currentShotIndex = 0; 
        totalTimeAdjustment = 0; 
        currentShotStartTime = Date.now(); 
    }
    
    // 3. Inicialización del Dashboard
    document.getElementById('production-name-display').textContent = productionPlan.name || 'Producción Sin Nombre';
    
    updateWrapTime(0); 
    loadShot(currentShotIndex);

    setInterval(updateCurrentTime, 1000); 
    startShotTimer(); 

    document.getElementById('complete-shot-btn').addEventListener('click', handleShotCompletion);
    document.getElementById('skip-shot-btn').addEventListener('click', handleSkipShot); 
});