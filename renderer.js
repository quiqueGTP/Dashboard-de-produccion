// renderer.js

const PLAN_KEY = 'productionPlanData'; // Clave para el plan maestro
const PROGRESS_KEY = 'productionProgressState'; // Clave para el progreso de tiempo
let nextShotId = 1;
let draggedItem = null;
let shotList = null;
let productionNameInput = null;
let saveButton = null; 

// =========================================================================
// FUNCIONES DE PERSISTENCIA
// =========================================================================

function savePlanToLocal(plan) {
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
}

function loadPlanFromLocal() {
    const data = localStorage.getItem(PLAN_KEY);
    return data ? JSON.parse(data) : { name: '', shots: [] };
}

function savePlan() {
    const productionName = productionNameInput.value.trim();
    const planData = {
        name: productionName, 
        shots: [] 
    };

    const shotRows = shotList.querySelectorAll('.shot-row');
    
    shotRows.forEach(row => {
        const durationValue = row.querySelector('.shot-duration').value.trim() || '60';

        // 1. Manejar las filas de BREAK
        if (row.classList.contains('break-row')) {
            planData.shots.push({
                id: row.dataset.shotId, 
                type: 'break',
                name: row.dataset.breakName,
                duration: durationValue, 
                model: 'PAUSA', // Actualizado
                action: 'PAUSA', // Actualizado
                props: 'PAUSA',
                camera: 'PAUSA',
                imageRef: ''
            });
            return; 
        }
        
        // 2. Manejar las filas de TOMA normal
        planData.shots.push({
            id: row.dataset.shotId,
            type: 'shot',
            duration: durationValue,
            model: row.querySelector('.shot-model').value.trim(), // <--- NUEVO CAMPO MODELO
            action: row.querySelector('.shot-action').value.trim(), // <--- CAMPO ACCIÓN
            props: row.querySelector('.shot-props').value.trim(),
            camera: row.querySelector('.shot-camera-details').value.trim(),
            imageRef: row.querySelector('.shot-image-url').value.trim() 
        });
    });

    try {
        savePlanToLocal(planData);
        return true;
    } catch(e) {
        console.error("Error al guardar el plan:", e);
        alert("ERROR: No se pudo guardar el plan localmente.");
        return false;
    }
}


// =========================================================================
// EXPORTACIÓN A CSV
// =========================================================================

function convertToCSV(planData) {
    const shots = planData.shots || [];
    const cleanValue = (val) => `"${(val || '').toString().replace(/"/g, '""').trim()}"`;

    // 1. Definir el encabezado del CSV
    const headers = [
        "TIPO", "DURACION (min)", "TOMA ID", "MODELO/TALENTO", "ACCIÓN", "FOTOREFERENCIA (URL)", 
        "PROPS/ARTE", "CÁMARA/TÉCNICO"
    ];
    let csv = headers.join(',') + '\n';

    // 2. Iterar sobre las tomas para crear las filas
    shots.forEach(shot => {
        const row = [
            cleanValue(shot.type === 'break' ? 'PAUSA' : 'TOMA'),
            cleanValue(shot.duration),
            cleanValue(shot.id),
            cleanValue(shot.model), // Nuevo campo
            cleanValue(shot.action), // Nuevo campo
            cleanValue(shot.imageRef),
            cleanValue(shot.props),
            cleanValue(shot.camera)
        ];
        csv += row.join(',') + '\n';
    });

    return csv;
}


// =========================================================================
// DRAG AND DROP & RENDERIZADO
// =========================================================================

function updateRowNumbers() {
    const shotRows = document.querySelectorAll('#shot-body .shot-row');
    shotRows.forEach((row, index) => {
        const newId = index + 1;
        row.querySelector('td:first-child').textContent = row.classList.contains('break-row') ? 'BREAK' : newId; 
        row.dataset.shotId = row.classList.contains('break-row') ? row.dataset.shotId : newId; 
    });
    nextShotId = shotRows.length + 1;
}

function addDragListeners(row) {
    row.addEventListener('dragstart', (e) => {
        draggedItem = row;
        e.dataTransfer.setData('text/plain', row.dataset.shotId); 
        setTimeout(() => row.classList.add('dragging'), 0);
    });

    row.addEventListener('dragend', () => {
        setTimeout(() => {
            row.classList.remove('dragging');
            draggedItem = null;
            updateRowNumbers(); 
            savePlan(); 
        }, 0);
    });

    row.addEventListener('dragover', (e) => {
        e.preventDefault(); 
        if (row !== draggedItem && draggedItem) {
             row.classList.add('active-drop');
        }
    });

    row.addEventListener('dragleave', () => {
        row.classList.remove('active-drop');
    });

    row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('active-drop');
        
        if (row !== draggedItem && draggedItem) {
            const dropTarget = row.nextSibling === draggedItem ? row : row.nextSibling;
            shotList.insertBefore(draggedItem, dropTarget);
        }
    });
}

function createShotRow(id, data = {}) {
    const row = document.createElement('tr');
    row.className = 'shot-row';
    row.draggable = true; 
    row.dataset.shotId = id;
    
    row.innerHTML = `
        <td>${id}</td>
        <td><input type="text" class="shot-image-url" placeholder="URL de la foto" value="${data.imageRef || ''}"></td>
        <td><input type="number" class="shot-duration" value="${data.duration || 60}" min="5"></td>
        <td><input type="text" class="shot-model" placeholder="Ej: Juan Pérez" value="${data.model || ''}"></td> <td><input type="text" class="shot-action" placeholder="Ej: Caminando, Riendo" value="${data.action || ''}"></td> <td><input type="text" class="shot-props" placeholder="Vestuario, utilería..." value="${data.props || ''}"></td>
        <td><input type="text" class="shot-camera-details" placeholder="Lente, ángulo..." value="${data.camera || ''}"></td>
        <td><button class="remove-shot-btn">X</button></td>
    `;
    
    row.querySelector('.remove-shot-btn').addEventListener('click', (e) => {
        e.target.closest('tr').remove();
        updateRowNumbers();
        savePlan(); 
    });

    addDragListeners(row);
    
    row.querySelectorAll('input').forEach(input => {
        input.addEventListener('input', () => {
            clearTimeout(input.saveTimeout);
            input.saveTimeout = setTimeout(savePlan, 500); 
        });
    });

    return row;
}

function createBreakRow(name, data = {}) {
    const defaultDuration = (name === 'Desayuno') ? 30 : 60; 
    const row = document.createElement('tr');
    row.className = 'shot-row break-row'; 
    row.draggable = true; 
    row.dataset.shotId = data.id || 'BREAK'; 
    row.dataset.breakName = name;
    
    row.innerHTML = `
        <td style="background-color: #4CAF50; color: white; font-weight: bold;">BREAK</td>
        <td colspan="4" style="background-color: #4CAF50; color: white; font-weight: bold; text-align: center;">PAUSA DE ${name.toUpperCase()}</td> <td><input type="number" class="shot-duration" value="${data.duration || defaultDuration}" min="5" style="background-color: #e8f5e9;"></td>
        <td></td> 
        <td><button class="remove-shot-btn">X</button></td>
    `;
    
    row.querySelector('.remove-shot-btn').addEventListener('click', (e) => {
        e.target.closest('tr').remove();
        updateRowNumbers();
        savePlan(); 
    });

    addDragListeners(row);
    return row;
}


// =========================================================================
// INICIO DE LA APLICACIÓN
// =========================================================================

document.addEventListener('DOMContentLoaded', () => {
    // Inicializar variables globales
    shotList = document.getElementById('shot-body'); 
    const addButton = document.getElementById('add-shot-btn');
    productionNameInput = document.getElementById('production-name');
    saveButton = document.getElementById('save-plan-btn');
    const startButton = document.getElementById('start-production-btn');
    const resetButton = document.getElementById('reset-session-btn'); 
    const exportButton = document.getElementById('export-csv-btn');
    
    // 1. Cargar datos guardados previamente
    const savedPlan = loadPlanFromLocal();
    productionNameInput.value = savedPlan.name || '';
    
    if (savedPlan.shots && savedPlan.shots.length > 0) {
        savedPlan.shots.forEach(shot => {
            if (shot.type === 'break') {
                 shotList.appendChild(createBreakRow(shot.name, shot));
            } else {
                 shotList.appendChild(createShotRow(nextShotId++, shot));
            }
        });
        updateRowNumbers();
    } else {
        shotList.appendChild(createShotRow(nextShotId++));
    }
    
    // 2. Eventos para añadir nuevas filas
    addButton.addEventListener('click', () => {
        shotList.appendChild(createShotRow(nextShotId++));
        updateRowNumbers();
        savePlan();
    });

    // LISTENERS PARA BREAKS
    document.getElementById('add-break-desayuno-btn').addEventListener('click', () => {
        shotList.appendChild(createBreakRow('Desayuno'));
        updateRowNumbers();
        savePlan();
    });
    
    document.getElementById('add-break-almuerzo-btn').addEventListener('click', () => {
        shotList.appendChild(createBreakRow('Almuerzo'));
        updateRowNumbers();
        savePlan();
    });

    document.getElementById('add-break-cena-btn').addEventListener('click', () => {
        shotList.appendChild(createBreakRow('Cena'));
        updateRowNumbers();
        savePlan();
    });

    // 3. Listener para el botón de EXPORTAR
    exportButton.addEventListener('click', () => {
        const planData = loadPlanFromLocal();
        
        if (!planData || planData.shots.length === 0) {
            alert('No hay tomas en el plan para exportar.');
            return;
        }

        const csvString = convertToCSV(planData);
        
        const blob = new Blob(["\uFEFF", csvString], { type: 'text/csv;charset=utf-8;' }); 
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        
        const filename = (planData.name || 'Cronograma-Produccion')
                            .replace(/[^a-z0-9]/gi, '_')
                            .toLowerCase();
                            
        a.href = url;
        a.download = `${filename}.csv`;
        
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        alert(`¡Exportación exitosa! Archivo ${filename}.csv descargado.`);
    });
    
    // 4. Listeners principales
    saveButton.addEventListener('click', () => {
        if (savePlan()) {
             alert(`Plan '${productionNameInput.value.trim()}' guardado localmente.`);
        }
    });

    startButton.addEventListener('click', () => {
        if (savePlan()) {
            window.location.href = 'dashboard.html';
        } else {
            alert('No se puede iniciar. Error al guardar el plan.');
        }
    });
    
    resetButton.addEventListener('click', () => {
        if (confirm('¿Estás seguro que quieres reiniciar el progreso de la sesión? Esto NO borrará el plan de tomas. El dashboard iniciará desde la Toma #1.')) {
            localStorage.removeItem(PROGRESS_KEY); 
            
            alert('✅ ¡Progreso del día reiniciado! El plan maestro se ha mantenido. Recarga el dashboard para iniciar.');
        }
    });
});