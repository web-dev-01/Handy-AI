const videoElement = document.getElementById('webcam');
const canvasElement = document.getElementById('gesture-canvas');
const canvasCtx = canvasElement.getContext('2d');

const boardContainer = document.querySelector('.board-container');
const workspaceCanvas = document.getElementById('workspace-canvas');
const wsCtx = workspaceCanvas.getContext('2d');

function resizeCanvas() {
    workspaceCanvas.width = boardContainer.clientWidth;
    workspaceCanvas.height = boardContainer.clientHeight;
    redrawWorkspace();
}
window.addEventListener('resize', resizeCanvas);
setTimeout(resizeCanvas, 50);
setTimeout(resizeCanvas, 300);

let currentTool = 'select'; 
let shapes = []; 
let isInteracting = false; 
let startPos = null;
let selectedShapeIndex = null;
let currentDrawingShape = null;

// Toolbar setup for static tools
const selectBtn = document.getElementById('selectBtn');
const pencilBtn = document.getElementById('pencilBtn');
const shapesMenuBtn = document.getElementById('shapesMenuBtn');
const shapesDropdown = document.getElementById('shapesDropdown');

[selectBtn, pencilBtn].forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tool, .shape-item').forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        currentTool = e.currentTarget.dataset.tool;
        shapesDropdown.classList.remove('show');
    });
});

document.getElementById('clearBtn').addEventListener('click', () => {
    shapes = [];
    redrawWorkspace();
});

// Download button logic
document.getElementById('downloadBtn').addEventListener('click', () => {
    // We create a temporary canvas to ensure we download with the cool dark background, 
    // rather than a transparent broken-looking image.
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = workspaceCanvas.width;
    tempCanvas.height = workspaceCanvas.height;
    const tCtx = tempCanvas.getContext('2d');
    
    // Fill background color
    tCtx.fillStyle = '#131722';
    tCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
    
    // Draw grid layer (optional if we want the actual beautiful grid, but simple dots are okay)
    tCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for(let i=0; i<tempCanvas.width; i+=30) {
        for(let j=0; j<tempCanvas.height; j+=30) {
            tCtx.beginPath();
            tCtx.arc(i, j, 1.5, 0, Math.PI*2);
            tCtx.fill();
        }
    }

    // Draw the actual drawings on top
    tCtx.drawImage(workspaceCanvas, 0, 0);
    
    // Trigger download
    const link = document.createElement('a');
    link.download = 'handy-ai-art.png';
    link.href = tempCanvas.toDataURL('image/png');
    link.click();
});

// GENERATE 50+ SHAPES DYNAMICALLY
const shapesList = [
    { id: 'rectangle', icon: '⬜', name: 'Rectangle' },
    { id: 'circle', icon: '⭕', name: 'Circle' },
    { id: 'line', icon: '〰️', name: 'Line' },
    { id: 'heart', icon: '❤️', name: 'Heart' },
    { id: 'moon', icon: '🌙', name: 'Moon' },
    { id: 'cross', icon: '➕', name: 'Cross' },
    { id: 'arrow-right', icon: '➡️', name: 'Arrow Right' },
];

// Add Regular Polygons (from Triangle [3] to Icosagon [20]) => 18 Shapes
for(let i = 3; i <= 20; i++) {
    shapesList.push({ id: `polygon-${i}`, icon: '⎔', name: `${i}-gon` });
}

// Add Stars (from 4-Pointed to 28-Pointed) => 25 Shapes
for(let i = 4; i <= 28; i++) {
    shapesList.push({ id: `star-${i}`, icon: '⭐', name: `Star ${i}` });
}
// Total = 7 + 18 + 25 = 50 Shapes!

shapesList.forEach(shape => {
    const btn = document.createElement('div');
    btn.className = 'shape-item';
    btn.innerHTML = `<span>${shape.icon}</span><span class="text">${shape.name}</span>`;
    btn.addEventListener('click', () => {
        currentTool = shape.id;
        document.querySelectorAll('.tool, .shape-item').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        shapesMenuBtn.classList.add('active');
        shapesDropdown.classList.remove('show'); // Hide on select
    });
    shapesDropdown.appendChild(btn);
});

shapesMenuBtn.addEventListener('click', () => {
    shapesDropdown.classList.toggle('show');
});


// MediaPipe Hands Init
const hands = new Hands({locateFile: (file) => {
  return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
}});
hands.setOptions({
  maxNumHands: 1,
  modelComplexity: 1,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.7
});
hands.onResults(onResults);

const camera = new Camera(videoElement, {
  onFrame: async () => { await hands.send({image: videoElement}); },
  width: 640, height: 480
});
camera.start();

function getDistance(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

function checkWritingGesture(landmarks) {
    const wrist = landmarks[0];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    
    const indexDist = getDistance(wrist, indexTip);
    const middleDist = getDistance(wrist, middleTip);
    return indexDist > (middleDist + 0.15);
}

let smoothX = 0, smoothY = 0;

function onResults(results) {
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, {color: '#06b6d4', lineWidth: 2});
        drawLandmarks(canvasCtx, landmarks, {color: '#4f46e5', lineWidth: 1, radius: 2});

        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        const pinchDistance = getDistance(thumbTip, indexTip);
        
        let targetX, targetY;
        let isActionActive = false;

        if (currentTool === 'pencil') {
            targetX = (1 - indexTip.x) * workspaceCanvas.width;
            targetY = indexTip.y * workspaceCanvas.height;
            isActionActive = checkWritingGesture(landmarks);

            if (isActionActive) {
                canvasCtx.beginPath();
                canvasCtx.arc(indexTip.x * canvasElement.width, indexTip.y * canvasElement.height, 8, 0, 2*Math.PI);
                canvasCtx.fillStyle = '#06b6d4'; 
                canvasCtx.fill();
            }
        } else {
            const pinchNormalizedX = (thumbTip.x + indexTip.x) / 2;
            const pinchNormalizedY = (thumbTip.y + indexTip.y) / 2;
            targetX = (1 - pinchNormalizedX) * workspaceCanvas.width;
            targetY = pinchNormalizedY * workspaceCanvas.height;

            const pinchThreshold = 0.035;
            isActionActive = pinchDistance < pinchThreshold;
            
            if (isActionActive) {
                canvasCtx.beginPath();
                canvasCtx.arc(thumbTip.x * canvasElement.width, thumbTip.y * canvasElement.height, 8, 0, 2*Math.PI);
                canvasCtx.fillStyle = '#10b981'; 
                canvasCtx.fill();
            }
        }

        const smoothing = 0.2;
        if (smoothX === 0 && smoothY === 0) {
            smoothX = targetX;
            smoothY = targetY;
        } else {
            smoothX += (targetX - smoothX) * smoothing;
            smoothY += (targetY - smoothY) * smoothing;
        }

        handleInteraction(smoothX, smoothY, isActionActive);
    } else {
        redrawWorkspace(); 
    }
    canvasCtx.restore();
}

function handleInteraction(x, y, currentlyActive) {
    if (currentlyActive && !isInteracting) {
        isInteracting = true;
        startPos = {x, y};

        if (currentTool === 'select') {
            selectedShapeIndex = null;
            for(let i = shapes.length - 1; i >= 0; i--) {
                if(isPointInShape(x, y, shapes[i])) {
                    selectedShapeIndex = i;
                    break;
                }
            }
        } else {
            if (currentTool === 'pencil') {
                currentDrawingShape = { type: 'pencil', points: [{x, y}], color: '#06b6d4' };
            } else {
                currentDrawingShape = { type: currentTool, startX: x, startY: y, endX: x, endY: y, color: '#f8fafc' };
            }
        }
    } else if (currentlyActive && isInteracting) {
        if (currentTool === 'select' && selectedShapeIndex !== null) {
            const dx = x - startPos.x;
            const dy = y - startPos.y;
            
            if (shapes[selectedShapeIndex].type === 'pencil') {
                shapes[selectedShapeIndex].points.forEach(pt => { pt.x += dx; pt.y += dy; });
            } else {
                shapes[selectedShapeIndex].startX += dx;
                shapes[selectedShapeIndex].startY += dy;
                shapes[selectedShapeIndex].endX += dx;
                shapes[selectedShapeIndex].endY += dy;
            }
            startPos = {x, y}; 
        } else if (currentDrawingShape) {
            if (currentDrawingShape.type === 'pencil') {
                currentDrawingShape.points.push({x, y});
            } else {
                currentDrawingShape.endX = x;
                currentDrawingShape.endY = y;
            }
        }
    } else if (!currentlyActive && isInteracting) {
        isInteracting = false;
        if (currentDrawingShape) {
            shapes.push(currentDrawingShape);
            currentDrawingShape = null;
        }
        selectedShapeIndex = null;
    }

    redrawWorkspace();
    
    wsCtx.beginPath();
    wsCtx.arc(x, y, 7, 0, Math.PI * 2);
    wsCtx.fillStyle = currentlyActive ? '#06b6d4' : 'rgba(255, 255, 255, 0.2)';
    wsCtx.fill();
    wsCtx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    wsCtx.lineWidth = 1.5;
    wsCtx.stroke();
}

function isPointInShape(px, py, shape) {
    const padding = 15;

    if (shape.type === 'pencil') {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        shape.points.forEach(pt => {
            if(pt.x < minX) minX = pt.x;
            if(pt.x > maxX) maxX = pt.x;
            if(pt.y < minY) minY = pt.y;
            if(pt.y > maxY) maxY = pt.y;
        });
        return px >= (minX - padding) && px <= (maxX + padding) && py >= (minY - padding) && py <= (maxY + padding);
    }

    const minX = Math.min(shape.startX, shape.endX);
    const maxX = Math.max(shape.startX, shape.endX);
    const minY = Math.min(shape.startY, shape.endY);
    const maxY = Math.max(shape.startY, shape.endY);
    
    // Bounds check covers all shapes logically since they expand inside StartX and EndX
    return px >= (minX - padding) && px <= (maxX + padding) && py >= (minY - padding) && py <= (maxY + padding);
}

function redrawWorkspace() {
    wsCtx.clearRect(0, 0, workspaceCanvas.width, workspaceCanvas.height);
    shapes.forEach(drawShape);
    if (currentDrawingShape) { drawShape(currentDrawingShape); }
}

function drawShape(shape) {
    wsCtx.beginPath();
    wsCtx.strokeStyle = shape.color || '#fff';
    wsCtx.lineWidth = 4;
    wsCtx.lineJoin = 'round';
    
    const cx = (shape.startX + shape.endX) / 2;
    const cy = (shape.startY + shape.endY) / 2;
    const width = Math.abs(shape.endX - shape.startX);
    const height = Math.abs(shape.endY - shape.startY);
    const radius = Math.sqrt(Math.pow(width/2, 2) + Math.pow(height/2, 2));

    if (shape.type === 'rectangle') {
        const minX = Math.min(shape.startX, shape.endX);
        const minY = Math.min(shape.startY, shape.endY);
        wsCtx.rect(minX, minY, width, height);
    } else if (shape.type === 'circle') {
        wsCtx.arc(shape.startX, shape.startY, Math.sqrt(Math.pow(shape.endX-shape.startX,2)+Math.pow(shape.endY-shape.startY,2)), 0, 2*Math.PI);
    } else if (shape.type === 'line') {
        wsCtx.moveTo(shape.startX, shape.startY);
        wsCtx.lineTo(shape.endX, shape.endY);
    } else if (shape.type === 'heart') {
        wsCtx.moveTo(cx, cy - height/4);
        wsCtx.bezierCurveTo(cx + width/2, cy - height*0.75, cx + width, cy + height/4, cx, cy + height/2);
        wsCtx.bezierCurveTo(cx - width, cy + height/4, cx - width/2, cy - height*0.75, cx, cy - height/4);
    } else if (shape.type === 'moon') {
        wsCtx.arc(cx, cy, radius, 0.5, Math.PI * 1.5);
        wsCtx.arc(cx + radius*0.3, cy, radius*0.8, Math.PI * 1.5, 0.5, true);
    } else if (shape.type === 'cross') {
        const w3 = width/3, h3 = height/3;
        wsCtx.moveTo(cx - w3/2, cy - height/2);
        wsCtx.lineTo(cx + w3/2, cy - height/2);
        wsCtx.lineTo(cx + w3/2, cy - h3/2);
        wsCtx.lineTo(cx + width/2, cy - h3/2);
        wsCtx.lineTo(cx + width/2, cy + h3/2);
        wsCtx.lineTo(cx + w3/2, cy + h3/2);
        wsCtx.lineTo(cx + w3/2, cy + height/2);
        wsCtx.lineTo(cx - w3/2, cy + height/2);
        wsCtx.lineTo(cx - w3/2, cy + h3/2);
        wsCtx.lineTo(cx - width/2, cy + h3/2);
        wsCtx.lineTo(cx - width/2, cy - h3/2);
        wsCtx.lineTo(cx - w3/2, cy - h3/2);
        wsCtx.closePath();
    } else if (shape.type === 'arrow-right') {
        wsCtx.moveTo(cx - width/2, cy - height/6);
        wsCtx.lineTo(cx + width/6, cy - height/6);
        wsCtx.lineTo(cx + width/6, cy - height/2);
        wsCtx.lineTo(cx + width/2, cy);
        wsCtx.lineTo(cx + width/6, cy + height/2);
        wsCtx.lineTo(cx + width/6, cy + height/6);
        wsCtx.lineTo(cx - width/2, cy + height/6);
        wsCtx.closePath();
    } else if (shape.type && shape.type.startsWith('polygon-')) {
        const sides = parseInt(shape.type.split('-')[1]);
        const rot = -Math.PI/2;
        wsCtx.moveTo(cx + radius * Math.cos(rot), cy + radius * Math.sin(rot));
        for (let i = 1; i <= sides; i++) {
            wsCtx.lineTo(cx + radius * Math.cos(rot + i * 2 * Math.PI / sides), cy + radius * Math.sin(rot + i * 2 * Math.PI / sides));
        }
        wsCtx.closePath();
    } else if (shape.type && shape.type.startsWith('star-')) {
        const points = parseInt(shape.type.split('-')[1]);
        let rot = -Math.PI / 2;
        const step = Math.PI / points;
        const innerRadius = radius * 0.4;
        wsCtx.moveTo(cx, cy - radius);
        for(let i=0; i<points; i++){
            wsCtx.lineTo(cx + Math.cos(rot)*radius, cy + Math.sin(rot)*radius);
            rot += step;
            wsCtx.lineTo(cx + Math.cos(rot)*innerRadius, cy + Math.sin(rot)*innerRadius);
            rot += step;
        }
        wsCtx.closePath();
    } else if (shape.type === 'pencil') {
        if (shape.points && shape.points.length > 0) {
            wsCtx.lineCap = 'round';
            wsCtx.moveTo(shape.points[0].x, shape.points[0].y);
            
            for (let i = 1; i < shape.points.length - 2; i++) {
                const xc = (shape.points[i].x + shape.points[i + 1].x) / 2;
                const yc = (shape.points[i].y + shape.points[i + 1].y) / 2;
                wsCtx.quadraticCurveTo(shape.points[i].x, shape.points[i].y, xc, yc);
            }
            if (shape.points.length > 2) {
                wsCtx.quadraticCurveTo(
                   shape.points[shape.points.length-2].x, shape.points[shape.points.length-2].y, 
                   shape.points[shape.points.length-1].x, shape.points[shape.points.length-1].y
                );
            } else if(shape.points.length === 2) {
                wsCtx.lineTo(shape.points[1].x, shape.points[1].y);
            }
        }
    }
    
    if(shape.type !== 'line' && shape.type !== 'pencil') {
       wsCtx.fillStyle = 'rgba(79, 70, 229, 0.15)';
       wsCtx.fill();
    }
    wsCtx.stroke();
}
