import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { CSG } from 'three-csg-ts';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
// 初始化场景
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f0f0);
const gui = new GUI();

// 初始化相机
const width = window.innerWidth;
const height = window.innerHeight;
const camera = new THREE.PerspectiveCamera(75, width / height, 1, 3000);
camera.position.set(0, 1, 1);
camera.lookAt(0, 0, 0);

// WebGL渲染器设置
const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
    alpha: true
});
renderer.setSize(width, height);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

// 轨道控制器设置
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.screenSpacePanning = true;
controls.minDistance = 60;
controls.maxDistance = 200;
controls.maxPolarAngle = Math.PI;

// 鼠标靠近点放大支持：射线与鼠标工具
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let lastHoveredMarker = null;
const HOVER_SCALE = 2.5; // 放大倍数（相对于 marker 的基础大小）

function onPointerMove(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    const clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] && e.touches[0].clientX);
    const clientY = e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0] && e.touches[0].clientY);
    if (clientX == null || clientY == null) return;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    const markerObjects = selectablePoints.map(p => p.marker).filter(m => m && m.visible);
    if (markerObjects.length === 0) {
        if (lastHoveredMarker) { lastHoveredMarker.scale.set(1,1,1); lastHoveredMarker = null; }
        return;
    }
    const intersects = raycaster.intersectObjects(markerObjects, true);
    if (intersects.length > 0) {
        const m = intersects[0].object;
        if (lastHoveredMarker && lastHoveredMarker !== m) lastHoveredMarker.scale.set(1,1,1);
        if (m !== lastHoveredMarker) m.scale.set(HOVER_SCALE, HOVER_SCALE, HOVER_SCALE);
        lastHoveredMarker = m;
    } else {
        if (lastHoveredMarker) { lastHoveredMarker.scale.set(1,1,1); lastHoveredMarker = null; }
    }
}

window.addEventListener('mousemove', onPointerMove, { passive: true });
window.addEventListener('touchmove', onPointerMove, { passive: true });

const progressBarContainer = document.createElement('div');
progressBarContainer.style.position = 'fixed';
progressBarContainer.style.top = '20%';
progressBarContainer.style.left = '50%';
progressBarContainer.style.transform = 'translate(-50%, -50%)';
progressBarContainer.style.width = '300px';
progressBarContainer.style.height = '20px';
progressBarContainer.style.backgroundColor = 'rgba(0, 0, 0, 0.2)';
progressBarContainer.style.borderRadius = '10px';
progressBarContainer.style.zIndex = '1000';
progressBarContainer.style.display = 'none'; // 默认隐藏

const progressBar = document.createElement('div');
progressBar.style.height = '100%';
progressBar.style.width = '0%';
progressBar.style.backgroundColor = '#4CAF50';
progressBar.style.borderRadius = '8px';
progressBar.style.transition = 'width 0.1s ease';

const progressText = document.createElement('div');
progressText.style.position = 'absolute';
progressText.style.top = '100%';
progressText.style.left = '0';
progressText.style.right = '0';
progressText.style.textAlign = 'center';
progressText.style.marginTop = '5px';
progressText.style.color = 'white';
progressText.style.textShadow = '0 0 2px black';

progressBarContainer.appendChild(progressBar);
progressBarContainer.appendChild(progressText);
document.body.appendChild(progressBarContainer);
document.getElementById('undo-btn').onclick = undoLastOperation;

// 添加光照
function setupLights() {
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(5, 15, 10);
    directionalLight.castShadow = true; 
    scene.add(directionalLight);
    
    const directionalLight2 = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight2.position.set(-10, 8, -5);
    scene.add(directionalLight2);
 
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.4);
    rimLight.position.set(0, -10, 0); 
    scene.add(rimLight);

    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;
}

const BASE64_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+/';
const BITS_PER_INDEX = 9n; // 可支持 2^9 = 512 个可选点
const TOTAL_BITS = BITS_PER_INDEX * 2n; // 18 bits
const FIXED_ENCODE_LEN = 3; // 强制固定为 3 个 base64 字符

// 构建可选点位置到索引的映射（根据当前 selectablePoints）
function buildPointIndexMap() {
    const map = new Map();
    selectablePoints.forEach((p, i) => {
        const key = `${p.position.x.toFixed(3)}_${p.position.y.toFixed(3)}_${p.position.z.toFixed(3)}`;
        map.set(key, i);
    });
    return map;
}

function findPointIndexByPosition(pos) {
    // 先用精确字符串匹配
    const key = `${pos.x.toFixed(3)}_${pos.y.toFixed(3)}_${pos.z.toFixed(3)}`;
    const map = buildPointIndexMap();
    if (map.has(key)) return map.get(key);
    // 回退到最近点匹配（容差 0.2）
    let best = -1;
    let bestDist = 1e9;
    for (let i = 0; i < selectablePoints.length; i++) {
        const d = selectablePoints[i].position.distanceTo(pos);
        if (d < bestDist) { bestDist = d; best = i; }
    }
    return bestDist < 0.5 ? best : -1; // 超过容差则返回 -1
}

function encodePipe64ByIndices(startIndex, endIndex) {
    const big = (BigInt(startIndex) << BITS_PER_INDEX) | BigInt(endIndex);
    // 构建小端 base64 字符（LSB 首）
    let n = big;
    const chars = [];
    while (n > 0n) {
        const rem = Number(n & 63n);
        chars.push(BASE64_ALPHABET[rem]); // LSB first
        n = n >> 6n;
    }
    // 如果为空（值为0）则填充一个 '0' 字符（后续会补齐到长度）
    if (chars.length === 0) chars.push(BASE64_ALPHABET[0]);
    // 小端输出（不反转），并在右侧补齐到固定长度，保证字符串长度为 FIXED_ENCODE_LEN
    const s = chars.join('');
    return s.padEnd(FIXED_ENCODE_LEN, BASE64_ALPHABET[0]);
}

// 解码单段 64 编码字符串 -> { startIndex, endIndex }
function decodePipe64ToIndices(encoded) {
    // 容错：只保留有效字符
    // 注意：此处按照小端顺序解析（encode 使用小端输出），每个位置代表 64^i
    let n = 0n;
    let shift = 0n;
    for (let i = 0; i < encoded.length; i++) {
        const ch = encoded[i];
        const idx = BASE64_ALPHABET.indexOf(ch);
        if (idx === -1) continue; // 忽略非法字符
        n += (BigInt(idx) << shift);
        shift += 6n;
    }
    const mask = (1n << BITS_PER_INDEX) - 1n;
    const endIndex = Number(n & mask);
    const startIndex = Number((n >> BITS_PER_INDEX) & mask);
    return { startIndex, endIndex };
}

// 将小端（LSB-first）编码段解码为 BigInt（与 encodePipe64ByIndices 中的 big 值一致）
function decodePipe64ToBigIntLE(encoded) {
    let n = 0n;
    let shift = 0n;
    for (let i = 0; i < encoded.length; i++) {
        const ch = encoded[i];
        const idx = BASE64_ALPHABET.indexOf(ch);
        if (idx === -1) continue;
        n += (BigInt(idx) << shift);
        shift += 6n;
    }
    return n;
}

// 将常规（高位在前）base64 字符串转换为 BigInt（用于新编码 toBase64FromBigInt 的反向）
function base64StringToBigIntBE(s) {
    let n = 0n;
    for (let i = 0; i < s.length; i++) {
        const idx = BASE64_ALPHABET.indexOf(s[i]);
        if (idx === -1) continue;
        n = n * 64n + BigInt(idx);
    }
    return n;
}

// 返回按数值升序拼接的旧编码字符串（不改变原数组）
function getSortedOldCodeString() {
    if (!generatedPipes || generatedPipes.length === 0) return '';
    const arr = generatedPipes.map(seg => ({ seg, val: decodePipe64ToBigIntLE(seg) }));
    arr.sort((a, b) => (a.val < b.val ? -1 : a.val > b.val ? 1 : 0));
    return arr.map(x => x.seg).join('');
}

// 将两个点位置直接编码（封装）
function encodePipe64(startPos, endPos) {
    const si = findPointIndexByPosition(startPos);
    const ei = findPointIndexByPosition(endPos);
    const startIndex = si >= 0 ? si : 0;
    const endIndex = ei >= 0 ? ei : 0;
    // 为保证旧编码不受用户点击顺序影响，按索引升序排列
    const s = Math.min(startIndex, endIndex);
    const e = Math.max(startIndex, endIndex);
    return encodePipe64ByIndices(s, e);
}

function approxEqVec(a, b, tol = 0.5) {
    return Math.abs(a.x - b.x) < tol && Math.abs(a.y - b.y) < tol && Math.abs(a.z - b.z) < tol;
}

let currentMode = 'full'; 
let currentModel = null;
let currentColor = 0xffa200; // 默认颜色
let selectableMarkersVisible = false;
let selectablePoints = [];
let generatedPipes = []; // 存储生成的管道对应的配置字符
let generatedPipesNew = []; // 存储按照新编码规则生成的管道编码（并行于 generatedPipes）
let bezierPoints = [];
let markerSize = 0.75;
let modelHistory = [];
const MAX_HISTORY = 10;

// 更新进度条的函数
function updateProgress(percent, text = '') {
    progressBar.style.width = `${percent}%`;
    progressText.textContent = text || `${Math.round(percent)}%`;
    if (percent === 0) {
        progressBarContainer.style.display = 'block';
    } else if (percent >= 100) {
        setTimeout(() => {
            progressBarContainer.style.display = 'none';
        }, 500);
    }
}
// UI元素
const codeInput = document.getElementById('code-input');
const executeCodeBtn = document.getElementById('execute-code');

//半块积木的可点击点
document.getElementById('half-cube-btn').onclick = function() {
    modelHistory = [];
    currentMode = 'half';
    generatedPipes = [];
    generatedPipesNew = [];
    bezierPoints = [];
    updatePointDisplay();
    // 清空场景，只保留光源和坐标轴
    scene.children = scene.children.filter(child =>
        child instanceof THREE.Light 
    );
        // 加载half.glb
    const loader = new GLTFLoader();
    loader.load('basemodel/half.glb', gltf => {
        currentModel = gltf.scene.children[0];
        currentModel.traverse(child => {
            if (child.isMesh) {
                child.material = new THREE.MeshStandardMaterial({
                    color: currentColor,
                    metalness: 0.3,
                    roughness: 0.8,
                    flatShading: true,
                    side: THREE.DoubleSide,
                    transparent: false,
                    opacity: 1.0
                });
            }
        });
        scene.add(currentModel);
        currentModel.position.set(0, -24, 0);
        focusCameraOnModel(currentModel);
        generateHalfSelectablePoints();

        // 显示可点击点
        selectableMarkersVisible = true;
        selectablePoints.forEach(p => p.marker.visible = true);

        // 保存原始模型用于恢复
        originalModel = currentModel.clone();
    });
};

// 生成半块积木的可点击点
function generateHalfSelectablePoints() {
    // 清除旧marker
    for (const p of selectablePoints) {
        scene.remove(p.marker);
    }
    selectablePoints = [];

    const baseY = -24;
    const topY = 0;
    const coords = [0, 12, 22, -12, -22];
    // 只保留21个点组合（不含四角）
    const facePoints = [];
    for (let xi of coords) {
        for (let zi of coords) {
            // 排除四角
            if (Math.abs(xi) === 22 && Math.abs(zi) === 22) continue;
            facePoints.push([xi, zi]);
        }
    }
    // 底面
    for (const [x, z] of facePoints) {
        const pos = new THREE.Vector3(x, baseY, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        // 为表面点设置管道方向法线
        let pipeNormal= new THREE.Vector3(0, 1, 0);
        selectablePoints.push({
            position: pos,
            normal: pipeNormal,
            marker: marker
        });
    }
    // 顶面
    for (const [x, z] of facePoints) {
        const pos = new THREE.Vector3(x, topY, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        // 为表面点设置管道方向法线
        let pipeNormal= new THREE.Vector3(0, -1, 0);
        selectablePoints.push({
            position: pos,
            normal: pipeNormal,
            marker: marker
        });
    }
    const xs = [12, 0, -12];
    const ys = [-22, -12, -2];
    // 正面z=24
    for (const x of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(x, y, 24);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(0, 0, -1),
                marker: marker
            });
        }
    }
    for (const x of [22, -22]) {
        const y = -12;
        const pos = new THREE.Vector3(x, y, 24);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(0, 0, -1),
            marker: marker
        });
    }

    // 背面 z=-24
    for (const x of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(x, y, -24);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(0, 0, 1),
                marker: marker
            });
        }
    }
    for (const x of [22, -22]) {
        const y = -12;
        const pos = new THREE.Vector3(x, y, -24);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(0, 0, 1),
            marker: marker
        });
    }

    // 右面 x=+24
    for (const z of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(24, y, z);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(-1, 0, 0),
                marker: marker
            });
        }
    }
    for (const z of [22, -22]) {
        const y = -12;
        const pos = new THREE.Vector3(24, y, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(-1, 0, 0),
            marker: marker
        });
    }

    // 左面 x=-24
    for (const z of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(-24, y, z);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(1, 0, 0),
                marker: marker
            });
        }
    }
    for (const z of [22, -22]) {
        const y = -12;
        const pos = new THREE.Vector3(-24, y, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(1, 0, 0),
            marker: marker
        });
    }
    }
const obj = {
    color:0xffa200,
};
gui.addColor(obj, 'color').name('颜色').onChange(function(value){
    if(currentModel) {
        currentModel.traverse(child => {
            if (child.isMesh) {
                child.material.color.set(value);
            }
        });
    }
    currentColor = value;
});
gui.add({ size: markerSize }, 'size', 0.5, 1.2, 0.05)
    .name('点大小')
    .onChange(function(value) {
        markerSize = value;
        // 更新所有现有标记点的大小
        selectablePoints.forEach(p => {
            p.marker.geometry.dispose(); // 释放旧几何体
            p.marker.geometry = new THREE.SphereGeometry(markerSize, 16, 16);
        });
    });
//3/4积木模式
document.getElementById('threequater-cube-btn').onclick = function() {
    modelHistory = [];
    currentMode = 'threequater';
    generatedPipes = [];
    generatedPipesNew = [];
    bezierPoints = [];
    updatePointDisplay();
    // 清空场景，只保留光源和坐标轴
    scene.children = scene.children.filter(child =>
        child instanceof THREE.Light 
    );
    // 加载3/4模型
    const loader = new GLTFLoader();
    loader.load('basemodel/threequaters.glb', gltf => {
        currentModel = gltf.scene.children[0];
        currentModel.traverse(child => {
            if (child.isMesh) {
                child.material = new THREE.MeshStandardMaterial({
                    color: currentColor,
                    metalness: 0.3,
                    roughness: 0.8,
                    flatShading: true,
                    side: THREE.DoubleSide,
                    transparent: false,
                    opacity: 1.0
                });
            }
        });
        scene.add(currentModel);
        currentModel.position.set(0, -24, 0);
        focusCameraOnModel(currentModel);

        // 生成可点击点
        generate34SelectablePoints();
        selectableMarkersVisible = true;
        selectablePoints.forEach(p => p.marker.visible = true);

        // 保存原始模型用于恢复
        originalModel = currentModel.clone();
    });
};
//3/4积木的可点击点
function generate34SelectablePoints() {
    // 清除旧marker
    for (const p of selectablePoints) {
        scene.remove(p.marker);
    }
    selectablePoints = [];
    const baseY = -24;
    const topY = 12;
    const coords = [0, 12, 22, -12, -22];
    // 只保留21个点组合
    const facePoints = [];
    for (let xi of coords) {
        for (let zi of coords) {
            // 排除四角
            if (Math.abs(xi) === 22 && Math.abs(zi) === 22) continue;
            facePoints.push([xi, zi]);
        }
    }
    // 底面
    for (const [x, z] of facePoints) {
        const pos = new THREE.Vector3(x, baseY, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        // 为表面点设置管道方向法线
        let pipeNormal= new THREE.Vector3(0, 1, 0);
        selectablePoints.push({
            position: pos,
            normal: pipeNormal,
            marker: marker
        });
    }
    // 顶面
    for (const [x, z] of facePoints) {
        const pos = new THREE.Vector3(x, topY, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        // 为表面点设置管道方向法线
        let pipeNormal= new THREE.Vector3(0, -1, 0);
        selectablePoints.push({
            position: pos,
            normal: pipeNormal,
            marker: marker
        });
    }
    const xs = [12, 0, -12];
    const ys = [-22, -12, 0, 10];
    // 正面z=24
    for (const x of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(x, y, 24);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(0, 0, -1),
                marker: marker
            });
        }
    }
    for (const x of [22, -22]) {
    for (const y of [-12, 0]) { 
        const pos = new THREE.Vector3(x, y, 24);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(0, 0, -1),
            marker: marker
        });
    }
}
    // 背面
    for (const x of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(x, y, -24);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(0, 0, 1),
                marker: marker
            });
        }
    }
    for (const x of [22, -22]) {
    for (const y of [-12, 0]) {
        const pos = new THREE.Vector3(x, y, -24);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(0, 0, 1),
            marker: marker
        });
    }
}
    // 右面
    for (const z of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(24, y, z);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(-1, 0, 0),
                marker: marker
            });
        }
    }
    for (const z of [22, -22]) {
    for (const y of [-12, 0]) { 
        const pos = new THREE.Vector3(24, y, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(-1, 0, 0),
            marker: marker
        });
    }
}
    // 左面
    for (const z of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(-24, y, z);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(1, 0, 0),
                marker: marker
            });
        }
    }
    for (const z of [22, -22]) {
    for (const y of [-12, 0]) {
        const pos = new THREE.Vector3(-24, y, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(1, 0, 0),
            marker: marker
        });
    }
}
const customPos2 = new THREE.Vector3(0, 1, 0);
    const customMarker2 = showBezierPointMarker(customPos2, 0x00ffff);
    selectablePoints.push({
        position: customPos2,
        normal: new THREE.Vector3(0, -1, 0),
        marker: customMarker2
    });
}
function focusCameraOnModel(model) {
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    camera.position.copy(center);
    camera.position.set(70, 90, 90);
    camera.lookAt(center);
    controls.target.copy(center);
    controls.update();
}

function onWindowResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
}
//普通模式可选点
function generateSelectablePoints() {
    // 清除旧marker
    for (const p of selectablePoints) {
        scene.remove(p.marker);
    }
    selectablePoints = [];
    // 顶面y=48，底面y=0
    const baseY = -24;
    const topY = 24;
    const coords = [0, 12, 22, -12, -22]; 
    // 只保留21个点组合（不含四角）
    const facePoints = [];
    for (let xi of coords) {
        for (let zi of coords) {
            // 排除四角
            if (Math.abs(xi) === 22 && Math.abs(zi) === 22) continue;
            facePoints.push([xi, zi]);
        }
    }
    // 底面
    for (const [x, z] of facePoints) {
        const pos = new THREE.Vector3(x, baseY, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        // 为表面点设置管道方向法线
        let pipeNormal= new THREE.Vector3(0, 1, 0);
        selectablePoints.push({
            position: pos,
            normal: pipeNormal,
            marker: marker
        });
    }
    // 顶面
    for (const [x, z] of facePoints) {
        const pos = new THREE.Vector3(x, topY, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        // 为表面点设置管道方向法线
        let pipeNormal = new THREE.Vector3(0, -1, 0); 
        selectablePoints.push({
            position: pos,
            normal: pipeNormal,
            marker: marker
        });
    }
    const xs = [12, 0, -12];
    const ys = [-22, -12, 0, 12, 22];
    // 正面
    for (const x of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(x, y, 24);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(0, 0, -1),
                marker: marker
            });
        }
    }
    for (const x of [22, -22]) {
    for (const y of [-12, 0, 12]) { 
        const pos = new THREE.Vector3(x, y, 24);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(0, 0, -1),
            marker: marker
        });
    }
}
    // 背面
    for (const x of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(x, y, -24);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(0, 0, 1),
                marker: marker
            });
        }
    }
    for (const x of [22, -22]) {
    for (const y of [-12, 0, 12]) {
        const pos = new THREE.Vector3(x, y, -24);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(0, 0, 1),
            marker: marker
        });
    }
}
    // 右面
    for (const z of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(24, y, z);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(-1, 0, 0),
                marker: marker
            });
        }
    }
    for (const z of [22, -22]) {
    for (const y of [-12, 0, 12]) { 
        const pos = new THREE.Vector3(24, y, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(-1, 0, 0),
            marker: marker
        });
    }
}
    // 左面
    for (const z of xs) {
        for (const y of ys) {
            const pos = new THREE.Vector3(-24, y, z);
            const marker = showBezierPointMarker(pos, 0x00ffff);
            selectablePoints.push({
                position: pos,
                normal: new THREE.Vector3(1, 0, 0),
                marker: marker
            });
        }
    }
    for (const z of [22, -22]) {
    for (const y of [-12, 0, 12]) {
        const pos = new THREE.Vector3(-24, y, z);
        const marker = showBezierPointMarker(pos, 0x00ffff);
        selectablePoints.push({
            position: pos,
            normal: new THREE.Vector3(1, 0, 0),
            marker: marker
        });
    }
}
    const customPos = new THREE.Vector3(0, 13, 0);
        const customMarker = showBezierPointMarker(customPos, 0x00ffff);
        selectablePoints.push({
        position: customPos,
        normal: new THREE.Vector3(0, -1, 0),
        marker: customMarker
    });
}

// 可选点设置
function showBezierPointMarker(pos, color = 0xff00ff) {
    const geometry = new THREE.SphereGeometry(markerSize, 16, 16);
    const material = new THREE.MeshBasicMaterial({ color });
    const marker = new THREE.Mesh(geometry, material);
    marker.position.copy(pos);
    marker.userData.isBezierPoint = true;
    marker.visible = false; // 默认不显示
    // 记录基础 scale 用于在 GUI 改变尺寸后仍能正确恢复
    marker.userData.baseScale = 1;
    scene.add(marker);
    return marker;
}
// 识别编码功能
const resultDisplay = document.createElement('div');
resultDisplay.id = 'result-display';
resultDisplay.style.position = 'fixed';
resultDisplay.style.top = '39px';
resultDisplay.style.right = '1520px';
resultDisplay.style.backgroundColor = 'rgba(255, 255, 255, 0.7)';
resultDisplay.style.color = 'black';
resultDisplay.style.padding = '10px';
resultDisplay.style.borderRadius = '5px';
resultDisplay.style.zIndex = '100';
resultDisplay.style.border = '2px solid #4e9868ff';
resultDisplay.style.boxShadow = '0 2px 4px rgba(0,0,0,0.2)';
document.body.appendChild(resultDisplay);

function identifyGeneratedCode() {
    if (window.codeDisplayTimer) {
        clearTimeout(window.codeDisplayTimer);
        clearInterval(window.fadeOutInterval);
        resultDisplay.style.opacity = '1';
    }
    if (generatedPipes.length === 0) {
        resultDisplay.textContent = '尚未生成任何管道！';
        return;
    }
    const oldCode = getSortedOldCodeString();
    let displayText;
    if (!oldCode) {
        displayText = '没有有效的管道编码！';
    } else {
        const parts = [];
        if (oldCode) {
            if (currentMode === 'half') parts.push(`H-${oldCode}`);
            else if (currentMode === 'threequater') parts.push(`T-${oldCode}`);
            else parts.push(` ${oldCode}`);
        }
        displayText = parts.join(' ');
    }
    resultDisplay.textContent = displayText;
    // 淡出（保持原逻辑）
    window.codeDisplayTimer = setTimeout(() => {
        resultDisplay.style.opacity = '1';
        let opacity = 1;
        window.fadeOutInterval = setInterval(() => {
            opacity -= 0.05;
            resultDisplay.style.opacity = opacity;
            if (opacity <= 0) {
                clearInterval(window.fadeOutInterval);
                resultDisplay.textContent = '';
                resultDisplay.style.opacity = '1';
            }
        }, 100);
    }, 5000);
}

document.getElementById('identify-code-btn').onclick = identifyGeneratedCode;
document.getElementById('reset-points-btn').onclick = function() {
    clearBezierPointMarkers();
    // 根据当前模式生成对应积木的可点击点
    if (currentMode === 'half') {
        generateHalfSelectablePoints();
    } else if (currentMode === 'threequater') {
        generate34SelectablePoints();
    } else {
        generateSelectablePoints();
    }
    if (selectableMarkersVisible) {
        selectablePoints.forEach(p => p.marker.visible = true);
    }
};
// 贝塞尔相关
async function generateBezierPipeAndCSG(start, end, startNormal, endNormal, options = {}) {
    saveModelState();
    const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    
    await delay(10); 
    updateProgress(0, '准备布尔运算...');
    try {
        const distance = start.distanceTo(end);
        const normalDot = startNormal.clone().normalize().dot(endNormal.clone().normalize());
        await delay(50);
        updateProgress(10, '处理向量数据...');
        if (distance < 8 && normalDot < 0.2) {
            const avgNormal = startNormal.clone().add(endNormal).normalize();
            startNormal = avgNormal.clone();
            endNormal = avgNormal.clone();
        }
        const isSamePlane = Math.abs(normalDot - 1) < 0.001;
        const offset = 2;
        const startOffset = start.clone().add(startNormal.clone().normalize().multiplyScalar(-offset));
        const endOffset = end.clone().add(endNormal.clone().normalize().multiplyScalar(-offset));
        
        await delay(50);
        updateProgress(20, '准备模型数据...');
        
        const cube = currentModel;
        cube.updateMatrix();
        const cubeCSG = CSG.fromMesh(cube);
        
        await delay(100);
        updateProgress(30, '转换模型为CSG...');

        // 动态调整管道精度：根据已有管道与点距离自适应分段，保证曲线平滑
        let tubeSegments = 28;
        if (generatedPipes.length >= 2) {
            tubeSegments = 16;
        }
        // 根据起终点距离自适应增加细分，避免底部出现多边形面
        const chordLen = start.distanceTo(end);
        const adaptiveSeg = Math.max(16, Math.min(28, Math.round(chordLen * 2) + 12));
        tubeSegments = Math.max(tubeSegments, adaptiveSeg);
        let control1, control2;
        if (isSamePlane) {
            const extendLength = 18;
            control1 = start.clone().add(startNormal.clone().normalize().multiplyScalar(extendLength));
            control2 = end.clone().add(endNormal.clone().normalize().multiplyScalar(extendLength));
        } else {
            // 不同平面：使用原逻辑
            const ctrlLen = Math.min(20, distance * 0.45);
            control1 = startOffset.clone().add(startNormal.clone().normalize().multiplyScalar(ctrlLen));
            control2 = endOffset.clone().add(endNormal.clone().normalize().multiplyScalar(ctrlLen));
        }
        const curve = new THREE.CubicBezierCurve3(startOffset, control1, control2, endOffset);
        
        await delay(100);
        updateProgress(40, '生成贝塞尔曲线...');
        
        // 支持通过 options 覆盖半径（单位与以前一致）
        const tubeRadius = (typeof options.tubeRadius === 'number') ? options.tubeRadius : (19 / 2);
        // 增加径向分段数以提高截面平滑度
        const radialSegments = Math.max(12, Math.min(24, Math.round(24 + tubeRadius)));
        const tubeGeometry = new THREE.TubeGeometry(curve, tubeSegments, tubeRadius, radialSegments, false);
        // 计算法线以确保光滑渲染
        if (tubeGeometry.computeVertexNormals) tubeGeometry.computeVertexNormals();
        const tubeMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000, flatShading: false });
        const tubeMesh = new THREE.Mesh(tubeGeometry, tubeMaterial);
        tubeMesh.geometry.normalsNeedUpdate = true;
        tubeMesh.updateMatrix();
        const tubeCSG = CSG.fromMesh(tubeMesh);
        
        await delay(100);
        updateProgress(60, '生成管道CSG...');

        const autoCode = encodePipe64(start, end);
        generatedPipes.push(autoCode);
        
        await delay(50);
        updateProgress(70, '匹配管道类型...');

        // 执行布尔运算
        const resultCSG = cubeCSG.subtract(tubeCSG);
        
        await delay(150);
        updateProgress(85, '执行布尔运算...');
        
        const result = CSG.toMesh(resultCSG, cube.matrix);
        result.material = new THREE.MeshStandardMaterial({
            color: currentColor,
            metalness: 0.3,
            roughness: 0.8,
            flatShading: false,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 1.0
        });
        result.position.set(0, -24, 0);
        result.updateMatrix();

        scene.remove(currentModel);
        currentModel = result;
        scene.add(currentModel);
        
        await delay(50);
        updateProgress(100, '布尔运算完成!');
    } catch (error) {
        console.error('布尔运算出错:', error);
        updateProgress(0, '超出管道限制!');
        setTimeout(() => {
            progressBarContainer.style.display = 'none';
        }, 2000);
    }
}
function saveModelState() {
    if (currentModel) {
        // 克隆当前模型作为历史记录
        const clonedModel = currentModel.clone();
        // 深拷贝材质以保持颜色等属性
        clonedModel.traverse(child => {
            if (child.isMesh) {
                child.material = child.material.clone();
            }
        });
        // 保存当前管道编码状态
        const state = {
            model: clonedModel,
                pipes: [...generatedPipes],
                pipesNew: [...generatedPipesNew]
        };
        // 添加到历史记录
        modelHistory.push(state);
        // 限制历史记录数量
        if (modelHistory.length > MAX_HISTORY) {
            modelHistory.shift(); // 移除最旧的记录
        }
    }
}
// 撤销最后一次操作
function undoLastOperation() {
    if (modelHistory.length === 0) {
        alert('没有可撤销的操作');
        return;
    }
    const lastState = modelHistory.pop();
    scene.remove(currentModel);
    currentModel = lastState.model;
    scene.add(currentModel);
    generatedPipes = lastState.pipes;
    generatedPipesNew = lastState.pipesNew || [];
    clearBezierPointMarkers();
    
    // 重新生成可点击点
    if (currentMode === 'half') {
        generateHalfSelectablePoints();
    } else if (currentMode === 'threequater') {
        generate34SelectablePoints();
    } else {
        generateSelectablePoints();
    }
    
    if (selectableMarkersVisible) {
        selectablePoints.forEach(p => p.marker.visible = true);
    }
    
    console.log('已撤销上一次操作');
}

// 选中点坐标显示区域
const pointDisplay = document.createElement('div');
pointDisplay.id = 'point-display';
pointDisplay.style.position = 'fixed';
pointDisplay.style.top = '30px';
pointDisplay.style.right = '1240px';
pointDisplay.style.backgroundColor = 'rgba(255,255,255,0.7)';
pointDisplay.style.color = 'black';
pointDisplay.style.padding = '10px';
pointDisplay.style.borderRadius = '5px';
pointDisplay.style.zIndex = '101';
pointDisplay.style.border = '2px solid #e79406ff';
pointDisplay.style.boxShadow = '0 2px 4px rgba(0,0,0,0.2)';
document.body.appendChild(pointDisplay);
updatePointDisplay();

// 更新选中点坐标显示
function updatePointDisplay() {
    let html = '';
    if (bezierPoints[0]) {
        const p = bezierPoints[0].position;
        html += `起点坐标：(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})<br>`;
    } else {
        html += '起点坐标：?<br>';
    }
    
    if (bezierPoints[1]) {
        const p = bezierPoints[1].position;
        html += `终点坐标：(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
    } else {
        html += '终点坐标：?';
    }
    pointDisplay.innerHTML = html;
}

function clearBezierPointMarkers() {
    for (const p of selectablePoints) {
        p.marker.material.color.set(0x00ffff);
        if (selectableMarkersVisible) {
            p.marker.visible = true;
        }
    }
    bezierPoints = [];
    updatePointDisplay();
}

//点击事件（限制第二点的可选性）
function onBezierCubeClick(event) {
    if (bezierPoints.length >= 2) return;
    const mouse = new THREE.Vector2();
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);

    let topY = 24;
    let topY2 = 22;
    let topY3 = 12;
    if (currentMode === 'half') { topY = 0; topY2 = -2; topY3 = -12; }
    else if (currentMode === 'threequater') { topY = 12; topY2 = 10; topY3 = 0; }
    let availableMarkers = selectablePoints
        .filter(p => {
            if (bezierPoints.length === 1) {
                const first = bezierPoints[0];
                const firstPos = first.position;
                const firstNormal = first.normal;
                const currentPos = p.position;
                const currentNormal = p.normal;
//对于边上的点，距离小于13无法选择
    if ((Math.abs(firstPos.x - 22) < 0.1 && Math.abs(currentPos.x - 22) < 0.1) ||(Math.abs(firstPos.x + 22) < 0.1 && Math.abs(currentPos.x + 22) < 0.1)) { if(firstPos.distanceTo(currentPos) < 13) { return false; } return true;}
    if ((Math.abs(firstPos.y + 22) < 0.1 && Math.abs(currentPos.y + 22) < 0.1) ||(Math.abs(firstPos.y - topY2) < 0.1 && Math.abs(currentPos.y - topY2) < 0.1)) { if(firstPos.distanceTo(currentPos) < 13) { return false; } return true;}
    if ((Math.abs(firstPos.z - 22) < 0.1 && Math.abs(currentPos.z - 22) < 0.1) ||(Math.abs(firstPos.z + 22) < 0.1 && Math.abs(currentPos.z + 22) < 0.1)) { if(firstPos.distanceTo(currentPos) < 13) { return false; } return true;}

    if (Math.abs(firstPos.x - 22) < 0.1 && Math.abs(currentPos.x - 12) < 0.1) {  return false;}
    if (Math.abs(firstPos.x + 22) < 0.1 && Math.abs(currentPos.x + 12) < 0.1) {  return false;}
    if (Math.abs(firstPos.y + 22) < 0.1 && Math.abs(currentPos.y + 12) < 0.1) {  return false;}
    if (Math.abs(firstPos.y - topY2) < 0.1 && Math.abs(currentPos.y - topY3) < 0.1) {  return false;}
    if (Math.abs(firstPos.z - 22) < 0.1 && Math.abs(currentPos.z - 12) < 0.1) {  return false;}
    if (Math.abs(firstPos.z + 22) < 0.1 && Math.abs(currentPos.z + 12) < 0.1) {  return false;}

    if (Math.abs(firstPos.x +24) < 0.1 &&(Math.abs(firstPos.z - 22) < 0.1 || Math.abs(firstPos.z + 22) < 0.1 ||Math.abs(firstPos.y + 22) < 0.1 || Math.abs(firstPos.y - topY2) < 0.1)) {if (Math.abs(currentPos.x - 22) < 0.1) { return false;}}
    if (Math.abs(firstPos.x -24) < 0.1 &&(Math.abs(firstPos.z - 22) < 0.1 || Math.abs(firstPos.z + 22) < 0.1 ||Math.abs(firstPos.y + 22) < 0.1 || Math.abs(firstPos.y - topY2) < 0.1)) {if (Math.abs(currentPos.x + 22) < 0.1) { return false;}}
    if (Math.abs(firstPos.y - topY) < 0.1 &&(Math.abs(firstPos.x - 22) < 0.1 || Math.abs(firstPos.x + 22) < 0.1 ||Math.abs(firstPos.z - 22) < 0.1 || Math.abs(firstPos.z + 22) < 0.1)) {if (Math.abs(currentPos.y + 22) < 0.1) { return false;}}
    if (Math.abs(firstPos.y +24) < 0.1 &&(Math.abs(firstPos.x - 22) < 0.1 || Math.abs(firstPos.x + 22) < 0.1 ||Math.abs(firstPos.z - 22) < 0.1 || Math.abs(firstPos.z + 22) < 0.1)) {if (Math.abs(currentPos.y - topY2) < 0.1) { return false;}}
    if (Math.abs(firstPos.z -24) < 0.1 &&(Math.abs(firstPos.x - 22) < 0.1 || Math.abs(firstPos.x + 22) < 0.1 ||Math.abs(firstPos.y + 22) < 0.1 || Math.abs(firstPos.y - topY2) < 0.1)) {if (Math.abs(currentPos.z + 22) < 0.1) { return false;}}
    if (Math.abs(firstPos.z +24) < 0.1 &&(Math.abs(firstPos.x - 22) < 0.1 || Math.abs(firstPos.x + 22) < 0.1 ||Math.abs(firstPos.y + 22) < 0.1 || Math.abs(firstPos.y - topY2) < 0.1)) {if (Math.abs(currentPos.z - 22) < 0.1) { return false;}}
    
    const normalDot = firstNormal.clone().normalize().dot(currentNormal.clone().normalize());
    const isSamePlane = Math.abs(normalDot - 1) < 0.001;
    if (isSamePlane) {const dist = firstPos.distanceTo(currentPos);if (dist < 23) return false;}
                
    if (Math.abs(firstPos.y + 24) < 0.1 && (Math.abs(currentPos.y + 22) < 0.1 ||Math.abs(currentPos.x - 22) < 0.1 ||Math.abs(currentPos.x + 22) < 0.1||Math.abs(currentPos.z - 22) < 0.1 ||Math.abs(currentPos.z + 22) < 0.1)) return false;
    if (Math.abs(firstPos.y - topY) < 0.1 &&(Math.abs(currentPos.y - topY2) < 0.1 ||Math.abs(currentPos.x - 22) < 0.1 ||Math.abs(currentPos.x + 22) < 0.1 ||Math.abs(currentPos.z - 22) < 0.1 ||Math.abs(currentPos.z + 22) < 0.1)) return false;
    if (Math.abs(firstPos.z - 24) < 0.1 && (Math.abs(currentPos.z - 22) < 0.1||Math.abs(currentPos.x - 22) < 0.1 ||Math.abs(currentPos.x + 22) < 0.1||Math.abs(currentPos.y + 22) < 0.1 ||Math.abs(currentPos.y - topY2) < 0.1)) return false;
    if (Math.abs(firstPos.z + 24) < 0.1 && (Math.abs(currentPos.z + 22) < 0.1||Math.abs(currentPos.x - 22) < 0.1 ||Math.abs(currentPos.x + 22) < 0.1||Math.abs(currentPos.y + 22) < 0.1 ||Math.abs(currentPos.y - topY2) < 0.1)) return false;
    if (Math.abs(firstPos.x - 24) < 0.1 && (Math.abs(currentPos.x - 22) < 0.1||Math.abs(currentPos.z - 22) < 0.1 ||Math.abs(currentPos.z + 22) < 0.1||Math.abs(currentPos.y + 22) < 0.1 ||Math.abs(currentPos.y - topY2) < 0.1)) return false;
    if (Math.abs(firstPos.x + 24) < 0.1 && (Math.abs(currentPos.x + 22) < 0.1||Math.abs(currentPos.z - 22) < 0.1 ||Math.abs(currentPos.z + 22) < 0.1||Math.abs(currentPos.y + 22) < 0.1 ||Math.abs(currentPos.y - topY2) < 0.1)) return false;

    if (Math.abs(firstPos.y + 22) < 0.1 && Math.abs(currentPos.y +24) < 0.1 ) return false;
    if (Math.abs(firstPos.y - topY2) < 0.1 && Math.abs(currentPos.y - topY) < 0.1) return false;
    if (Math.abs(firstPos.z - 22) < 0.1 && Math.abs(currentPos.z - 24) < 0.1) return false;
    if (Math.abs(firstPos.z + 22) < 0.1 && Math.abs(currentPos.z + 24) < 0.1) return false;
    if (Math.abs(firstPos.x - 22) < 0.1 && Math.abs(currentPos.x - 24) < 0.1) return false;
    if (Math.abs(firstPos.x + 22) < 0.1 && Math.abs(currentPos.x + 24) < 0.1) return false;
//对于顶面、底面、左面、右面的边上z=22或-22的点的限制
    if (Math.abs(firstPos.z - 22) < 0.1 && Math.abs(firstPos.y - topY) < 0.1) {if (Math.abs(currentPos.y - topY) < 0.1 && Math.abs(currentPos.z - 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.z - 22) < 0.1 && Math.abs(firstPos.y +24) < 0.1) {if (Math.abs(currentPos.y +24) < 0.1 && Math.abs(currentPos.z - 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.z - 22) < 0.1 && Math.abs(firstPos.x + 24) < 0.1) {if (Math.abs(currentPos.x + 24) < 0.1 && Math.abs(currentPos.z - 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.z - 22) < 0.1 && Math.abs(firstPos.x - 24) < 0.1) {if (Math.abs(currentPos.x - 24) < 0.1 && Math.abs(currentPos.z - 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.z + 22) < 0.1 && Math.abs(firstPos.y - topY) < 0.1) {if (Math.abs(currentPos.y - topY) < 0.1 && Math.abs(currentPos.z + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.z + 22) < 0.1 && Math.abs(firstPos.y +24) < 0.1) {if (Math.abs(currentPos.y +24) < 0.1 && Math.abs(currentPos.z + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.z + 22) < 0.1 && Math.abs(firstPos.x + 24) < 0.1) {if (Math.abs(currentPos.x + 24) < 0.1 && Math.abs(currentPos.z + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.z + 22) < 0.1 && Math.abs(firstPos.x - 24) < 0.1) {if (Math.abs(currentPos.x - 24) < 0.1 && Math.abs(currentPos.z + 22) > 0.1) {return false;}}
//对于顶面、底面、前面、背面的边上x=22或-22的点的限制
    if (Math.abs(firstPos.x - 22) < 0.1 && Math.abs(firstPos.y - topY) < 0.1) {if (Math.abs(currentPos.y - topY) < 0.1 && Math.abs(currentPos.x - 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.x - 22) < 0.1 && Math.abs(firstPos.y +24) < 0.1) {if (Math.abs(currentPos.y +24) < 0.1 && Math.abs(currentPos.x - 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.x - 22) < 0.1 && Math.abs(firstPos.z - 24) < 0.1) {if (Math.abs(currentPos.z - 24) < 0.1 && Math.abs(currentPos.x - 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.x - 22) < 0.1 && Math.abs(firstPos.z + 24) < 0.1) {if (Math.abs(currentPos.z + 24) < 0.1 && Math.abs(currentPos.x - 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.x + 22) < 0.1 && Math.abs(firstPos.y - topY) < 0.1) {if (Math.abs(currentPos.y - topY) < 0.1 && Math.abs(currentPos.x + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.x + 22) < 0.1 && Math.abs(firstPos.y +24) < 0.1) {if (Math.abs(currentPos.y +24) < 0.1 && Math.abs(currentPos.x + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.x + 22) < 0.1 && Math.abs(firstPos.z - 24) < 0.1) {if (Math.abs(currentPos.z - 24) < 0.1 && Math.abs(currentPos.x + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.x + 22) < 0.1 && Math.abs(firstPos.z + 24) < 0.1) {if (Math.abs(currentPos.z + 24) < 0.1 && Math.abs(currentPos.x + 22) > 0.1) {return false;}}
//对于前面、背面、左面、右面的边上y=2或topY2的点的限制
    if (Math.abs(firstPos.y + 22) < 0.1 && Math.abs(firstPos.x - 24) < 0.1) {if (Math.abs(currentPos.x - 24) < 0.1 && Math.abs(currentPos.y + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.y + 22) < 0.1 && Math.abs(firstPos.x + 24) < 0.1) {if (Math.abs(currentPos.x + 24) < 0.1 && Math.abs(currentPos.y + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.y + 22) < 0.1 && Math.abs(firstPos.z - 24) < 0.1) {if (Math.abs(currentPos.x - 24) < 0.1 && Math.abs(currentPos.y + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.y + 22) < 0.1 && Math.abs(firstPos.z + 24) < 0.1) {if (Math.abs(currentPos.x + 24) < 0.1 && Math.abs(currentPos.y + 22) > 0.1) {return false;}}
    if (Math.abs(firstPos.y - topY2) < 0.1 && Math.abs(firstPos.x - 24) < 0.1) {if (Math.abs(currentPos.x - 24) < 0.1 && Math.abs(currentPos.y - topY2) > 0.1) {return false;}}                
    if (Math.abs(firstPos.y - topY2) < 0.1 && Math.abs(firstPos.x + 24) < 0.1) {if (Math.abs(currentPos.x + 24) < 0.1 && Math.abs(currentPos.y - topY2) > 0.1) {return false;}}
    if (Math.abs(firstPos.y - topY2) < 0.1 && Math.abs(firstPos.z - 24) < 0.1) {if (Math.abs(currentPos.x - 24) < 0.1 && Math.abs(currentPos.y - topY2) > 0.1) {return false;}}
    if (Math.abs(firstPos.y - topY2) < 0.1 && Math.abs(firstPos.z + 24) < 0.1) {if (Math.abs(currentPos.x + 24) < 0.1 && Math.abs(currentPos.y - topY2) > 0.1) {return false;}}
            }
            return true;
        })
        .map(p => p.marker);

    const intersects = raycaster.intersectObjects(availableMarkers, false);
    if (intersects.length > 0) {
        const marker = intersects[0].object;
        const idx = selectablePoints.findIndex(p => p.marker === marker);
        if (idx !== -1) {
            const { position, normal } = selectablePoints[idx];
            if (bezierPoints.findIndex(p =>
                Math.abs(p.position.x - position.x) < 0.1 &&
                Math.abs(p.position.y - position.y) < 0.1 &&
                Math.abs(p.position.z - position.z) < 0.1
            ) === -1) {
                bezierPoints.push({ position, normal });
                marker.material.color.set(bezierPoints.length === 1 ? 0xff0000 : 0x0f8000);
                updatePointDisplay();

                if (bezierPoints.length === 1) {
                    updateMarkerVisibilityAfterFirstSelection();
                }
            }
        }
    }
}
//限制第二点的可见性
function updateMarkerVisibilityAfterFirstSelection() {
    if (bezierPoints.length !== 1) return;
    const firstPoint = bezierPoints[0].position;
    const firstNormal = bezierPoints[0].normal;
    let topY = 24;
    let topY2 = 22;
    let topY3 = 12;
    if (currentMode === 'half') { topY = 0; topY2 = -12; topY3 =-22; }
    else if (currentMode === 'threequater') { topY = 12; topY2 = 0; topY3 =-10; }

    // 特殊点限制：如果起点为某些特殊坐标，则只显示白名单内的点（及特殊点本身），隐藏其他点
    // 基础(普通)模式特殊点 (0,37,0) -> 允许的 8 个点
    // 3/4 模式特殊点 (0,25,0) -> 允许的 4 个点
    const approxEq = (p, x, y, z, tol = 0.2) => Math.abs(p.x - x) < tol && Math.abs(p.y - y) < tol && Math.abs(p.z - z) < tol;
    let specialModeActive = false;
    let whitelist = [];
    // 普通模式特殊点
    if (currentMode === 'full' && approxEq(firstPoint, 0, 13, 0)) {
        specialModeActive = true;
        whitelist = [
            new THREE.Vector3(0,0,24), new THREE.Vector3(0,0,-24), new THREE.Vector3(-24,0,0), new THREE.Vector3(24,0,0),
            new THREE.Vector3(0,-12,24), new THREE.Vector3(0,-12,-24), new THREE.Vector3(-24,-12,0), new THREE.Vector3(24,-12,0)
        ];
    }
    // 3/4 模式特殊点
    if (currentMode === 'threequater' && approxEq(firstPoint, 0, 1, 0)) {
        specialModeActive = true;
        whitelist = [
            new THREE.Vector3(0,-12,24), new THREE.Vector3(0,-12,-24), new THREE.Vector3(-24,-12,0), new THREE.Vector3(24,-12,0)
        ];
    }

    selectablePoints.forEach(p => {
        // 始终保持已选中的点可见
        if (p.marker.material.color.getHex() === 0xff0000) {
            p.marker.visible = true;
            return;
        }
        // 如果启用了特殊点白名单逻辑，则只显示白名单内的点（及特殊点），其余隐藏
        if (specialModeActive) {
            // 如果当前点是特殊点本身，也保留
            if (approxEq(p.position, firstPoint.x, firstPoint.y, firstPoint.z)) { p.marker.visible = true; return; }
            // 在白名单中则显示
            let allowed = false;
            for (const w of whitelist) {
                if (p.position.distanceTo(w) < 0.5) { allowed = true; break; }
            }
            p.marker.visible = allowed;
            return;
        }
        const pos = p.position;
        const normal = p.normal;
        if ((Math.abs(firstPoint.x - 22) < 0.1 && Math.abs(pos.x - 22) < 0.1) ||(Math.abs(firstPoint.x + 22) < 0.1 && Math.abs(pos.x + 22) < 0.1)) {if (firstPoint.distanceTo(pos) <= 13) {p.marker.visible = false;return;}p.marker.visible = true;return;}
        if ((Math.abs(firstPoint.y + 22) < 0.1 && Math.abs(pos.y + 22) < 0.1) ||(Math.abs(firstPoint.y - topY2) < 0.1 && Math.abs(pos.y - topY2) < 0.1)){if (firstPoint.distanceTo(pos) <= 13) {p.marker.visible = false;return;}p.marker.visible = true;return;}
        if ((Math.abs(firstPoint.z - 22) < 0.1 && Math.abs(pos.z - 22) < 0.1) ||(Math.abs(firstPoint.z + 22) < 0.1 && Math.abs(pos.z + 22) < 0.1)) {if (firstPoint.distanceTo(pos) <= 13) {p.marker.visible = false;return;}p.marker.visible = true;return;}

        if ((Math.abs(firstPoint.x - 22) < 0.1) &&(Math.abs(pos.x - 12) < 0.1 )) {p.marker.visible = false;return;}
        if ((Math.abs(firstPoint.x + 22) < 0.1) &&(Math.abs(pos.x + 12) < 0.1 )) {p.marker.visible = false;return;}
        if ((Math.abs(firstPoint.y - topY2) < 0.1) &&(Math.abs(pos.y - topY3) < 0.1 )) {p.marker.visible = false;return;}
        if ((Math.abs(firstPoint.y + 22) < 0.1) &&(Math.abs(pos.y + 12) < 0.1 )) {p.marker.visible = false;return;}
        if ((Math.abs(firstPoint.z - 22) < 0.1) &&(Math.abs(pos.z - 12) < 0.1 )) {p.marker.visible = false;return;}
        if ((Math.abs(firstPoint.z + 22) < 0.1) &&(Math.abs(pos.z + 12) < 0.1 )) {p.marker.visible = false;return;}

        if (Math.abs(firstPoint.x + 24) < 0.1 &&(Math.abs(firstPoint.z - 22) < 0.1 || Math.abs(firstPoint.z + 22) < 0.1 || Math.abs(firstPoint.y + 22) < 0.1 || Math.abs(firstPoint.y - topY2) < 0.1)) {if (Math.abs(pos.x - 22) < 0.1) { p.marker.visible = false; return; }}
        if (Math.abs(firstPoint.x - 24) < 0.1 &&(Math.abs(firstPoint.z - 22) < 0.1 || Math.abs(firstPoint.z + 22) < 0.1 ||Math.abs(firstPoint.y + 22) < 0.1 || Math.abs(firstPoint.y - topY2) < 0.1)) {if (Math.abs(pos.x + 22) < 0.1) { p.marker.visible = false; return; }}
        if (Math.abs(firstPoint.y - topY) < 0.1 &&(Math.abs(firstPoint.x - 22) < 0.1 || Math.abs(firstPoint.x + 22) < 0.1 || Math.abs(firstPoint.z - 22) < 0.1 || Math.abs(firstPoint.z + 22) < 0.1)) {if (Math.abs(pos.y + 22) < 0.1) { p.marker.visible = false; return; }}
        if (Math.abs(firstPoint.y +24) < 0.1 &&(Math.abs(firstPoint.x - 22) < 0.1 || Math.abs(firstPoint.x + 22) < 0.1 || Math.abs(firstPoint.z - 22) < 0.1 || Math.abs(firstPoint.z + 22) < 0.1)) {if (Math.abs(pos.y - topY2) < 0.1) { p.marker.visible = false; return; }}
        if (Math.abs(firstPoint.z - 24) < 0.1 &&(Math.abs(firstPoint.x - 22) < 0.1 || Math.abs(firstPoint.x + 22) < 0.1 || Math.abs(firstPoint.y + 22) < 0.1 || Math.abs(firstPoint.y - topY2) < 0.1)) {if (Math.abs(pos.z + 22) < 0.1) { p.marker.visible = false; return; }}
        if (Math.abs(firstPoint.z + 24) < 0.1 &&(Math.abs(firstPoint.x - 22) < 0.1 || Math.abs(firstPoint.x + 22) < 0.1 || Math.abs(firstPoint.y + 22) < 0.1 || Math.abs(firstPoint.y - topY2) < 0.1)) {if (Math.abs(pos.z - 22) < 0.1) { p.marker.visible = false; return; }}
        
        const normalDot = firstNormal.clone().normalize().dot(normal.clone().normalize());
        const isSamePlane = Math.abs(normalDot - 1) < 0.001;
        if (isSamePlane) {const dist = firstPoint.distanceTo(pos);if (dist < 23) {p.marker.visible = false;return;}}

        if (Math.abs(firstPoint.y +24) < 0.1 &&(Math.abs(pos.y + 22) < 0.1 ||Math.abs(pos.x - 22) < 0.1 ||Math.abs(pos.x + 22) < 0.1 ||Math.abs(pos.z - 22) < 0.1 ||Math.abs(pos.z + 22) < 0.1)) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.y - topY) < 0.1 && (Math.abs(pos.y - topY2) < 0.1 ||Math.abs(pos.x - 22) < 0.1 ||Math.abs(pos.x + 22) < 0.1 ||Math.abs(pos.z - 22) < 0.1 ||Math.abs(pos.z + 22) < 0.1)) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.z - 24) < 0.1 && (Math.abs(pos.z - 22) < 0.1 ||Math.abs(pos.x - 22) < 0.1 ||Math.abs(pos.x + 22) < 0.1 ||Math.abs(pos.y + 22) < 0.1 ||Math.abs(pos.y - topY2) < 0.1)) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.z + 24) < 0.1 && (Math.abs(pos.z + 22) < 0.1 ||Math.abs(pos.x - 22) < 0.1 ||Math.abs(pos.x + 22) < 0.1 ||Math.abs(pos.y + 22) < 0.1 ||Math.abs(pos.y - topY2) < 0.1)) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.x - 24) < 0.1 && (Math.abs(pos.x - 22) < 0.1 ||Math.abs(pos.z - 22) < 0.1 ||Math.abs(pos.z + 22) < 0.1 ||Math.abs(pos.y + 22) < 0.1 ||Math.abs(pos.y - topY2) < 0.1)) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.x + 24) < 0.1 && (Math.abs(pos.x + 22) < 0.1 ||Math.abs(pos.z - 22) < 0.1 ||Math.abs(pos.z + 22) < 0.1 ||Math.abs(pos.y + 22) < 0.1 ||Math.abs(pos.y - topY2) < 0.1)) { p.marker.visible = false; return; }

        if (Math.abs(firstPoint.y +22) < 0.1 && (Math.abs(pos.y +24) < 0.1 ||Math.abs(pos.y + 12) < 0.1 ||Math.abs(pos.z + 22) < 0.1)) { p.marker.visible = false; return;}
        if (Math.abs(firstPoint.y -topY2) < 0.1 && Math.abs(pos.y - topY) < 0.1) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.z - 22) < 0.1 && Math.abs(pos.z - 24) < 0.1) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.z + 22) < 0.1 && Math.abs(pos.z + 24) < 0.1) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.x - 22) < 0.1 && Math.abs(pos.x - 24) < 0.1) { p.marker.visible = false; return; }
        if (Math.abs(firstPoint.x + 22) < 0.1 && Math.abs(pos.x + 24) < 0.1) { p.marker.visible = false; return; }

        if (Math.abs(firstPoint.z - 22) < 0.1 && Math.abs(firstPoint.y - topY) < 0.1) {if (Math.abs(pos.y - topY) < 0.1 && Math.abs(pos.z - 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.z - 22) < 0.1 && Math.abs(firstPoint.y +24) < 0.1) {if (Math.abs(pos.y +24) < 0.1 && Math.abs(pos.z - 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.z - 22) < 0.1 && Math.abs(firstPoint.x + 24) < 0.1) {if (Math.abs(pos.x + 24) < 0.1 && Math.abs(pos.z - 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.z - 22) < 0.1 && Math.abs(firstPoint.x - 24) < 0.1) {if (Math.abs(pos.x - 24) < 0.1 && Math.abs(pos.z - 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.z + 22) < 0.1 && Math.abs(firstPoint.y - topY) < 0.1) {if (Math.abs(pos.y - topY) < 0.1 && Math.abs(pos.z + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.z + 22) < 0.1 && Math.abs(firstPoint.y +24) < 0.1) {if (Math.abs(pos.y +24) < 0.1 && Math.abs(pos.z + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.z + 22) < 0.1 && Math.abs(firstPoint.x + 24) < 0.1) {if (Math.abs(pos.x + 24) < 0.1 && Math.abs(pos.z + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.z + 22) < 0.1 && Math.abs(firstPoint.x - 24) < 0.1) {if (Math.abs(pos.x - 24) < 0.1 && Math.abs(pos.z + 22) > 0.1) {p.marker.visible = false; return;}}

        if (Math.abs(firstPoint.x - 22) < 0.1 && Math.abs(firstPoint.y - topY) < 0.1) {if (Math.abs(pos.y - topY) < 0.1 && Math.abs(pos.x - 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.x - 22) < 0.1 && Math.abs(firstPoint.y +24) < 0.1) {if (Math.abs(pos.y +24) < 0.1 && Math.abs(pos.x - 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.x - 22) < 0.1 && Math.abs(firstPoint.z - 24) < 0.1) {if (Math.abs(pos.z - 24) < 0.1 && Math.abs(pos.x - 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.x - 22) < 0.1 && Math.abs(firstPoint.z + 24) < 0.1) {if (Math.abs(pos.z + 24) < 0.1 && Math.abs(pos.x - 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.x + 22) < 0.1 && Math.abs(firstPoint.y - topY) < 0.1) {if (Math.abs(pos.y - topY) < 0.1 && Math.abs(pos.x + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.x + 22) < 0.1 && Math.abs(firstPoint.y +24) < 0.1) {if (Math.abs(pos.y +24) < 0.1 && Math.abs(pos.x + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.x + 22) < 0.1 && Math.abs(firstPoint.z - 24) < 0.1) {if (Math.abs(pos.z - 24) < 0.1 && Math.abs(pos.x + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.x + 22) < 0.1 && Math.abs(firstPoint.z + 24) < 0.1) {if (Math.abs(pos.z + 24) < 0.1 && Math.abs(pos.x + 22) > 0.1) {p.marker.visible = false; return;}}

        if (Math.abs(firstPoint.y + 22) < 0.1 && Math.abs(firstPoint.x - 24) < 0.1) {if (Math.abs(pos.x - 24) < 0.1 && Math.abs(pos.y + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.y + 22) < 0.1 && Math.abs(firstPoint.x + 24) < 0.1) {if (Math.abs(pos.x + 24) < 0.1 && Math.abs(pos.y + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.y + 22) < 0.1 && Math.abs(firstPoint.z - 24) < 0.1) {if (Math.abs(pos.z - 24) < 0.1 && Math.abs(pos.y + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.y + 22) < 0.1 && Math.abs(firstPoint.z + 24) < 0.1) {if (Math.abs(pos.z + 24) < 0.1 && Math.abs(pos.y + 22) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.y - topY2) < 0.1 && Math.abs(firstPoint.x - 24) < 0.1) {if (Math.abs(pos.x - 24) < 0.1 && Math.abs(pos.y - topY2) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.y - topY2) < 0.1 && Math.abs(firstPoint.x + 24) < 0.1) {if (Math.abs(pos.x + 24) < 0.1 && Math.abs(pos.y - topY2) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.y - topY2) < 0.1 && Math.abs(firstPoint.z - 24) < 0.1) {if (Math.abs(pos.z - 24) < 0.1 && Math.abs(pos.y - topY2) > 0.1) {p.marker.visible = false; return;}}
        if (Math.abs(firstPoint.y - topY2) < 0.1 && Math.abs(firstPoint.z + 24) < 0.1) {if (Math.abs(pos.z + 24) < 0.1 && Math.abs(pos.y - topY2) > 0.1) {p.marker.visible = false; return;}}

       
        p.marker.visible = true;
    });
}

function toggleSelectableMarkers() {
    selectableMarkersVisible = !selectableMarkersVisible;
    if (bezierPoints.length === 1) {
        updateMarkerVisibilityAfterFirstSelection();
    } else {
        selectablePoints.forEach(p => {
            p.marker.visible = selectableMarkersVisible;
        });
    }
};
document.getElementById('show-points-btn').onclick = toggleSelectableMarkers;

async function onBezierCSGButtonClick() {
    if (bezierPoints.length === 2) {
        const start = bezierPoints[0].position;
        const end = bezierPoints[1].position;
        const startNormal = bezierPoints[0].normal;
        const endNormal = bezierPoints[1].normal;
        await generateBezierPipeAndCSG(start, end, startNormal, endNormal);
        clearBezierPointMarkers();
        return;
    }

    // 特殊：普通模式下允许在正方体六个面中心点处只点一个点，点击生成管道即可生成
    if (bezierPoints.length === 1 && currentMode === 'full') {
        const p = bezierPoints[0].position;
        const normal = bezierPoints[0].normal;
        // 六个面中心点
        const centers = [
            new THREE.Vector3(0, 24, 0),
            new THREE.Vector3(0, -24, 0),
            new THREE.Vector3(0, 0, 24),
            new THREE.Vector3(0, 0, -24),
            new THREE.Vector3(24, 0, 0),
            new THREE.Vector3(-24, 0, 0)
        ];
        let isCenter = false;
        for (const c of centers) {
            if (approxEqVec(p, c, 0.5)) { isCenter = true; break; }
        }
        if (!isCenter) {
            alert('单点生成仅在正方体六面中心点允许，请选中面中心点或点击两个点。');
            return;
        }

        // 向 (0,0,0) 方向延长 44，形成样条线的第二点
        const dirToOrigin = new THREE.Vector3(0, 0, 0).sub(p).normalize();
        const endPoint = p.clone().add(dirToOrigin.multiplyScalar(44));
        const startNormal = normal.clone();
        const endNormal = normal.clone();
        // 特殊管道半径为 19
        await generateBezierPipeAndCSG(p.clone(), endPoint, startNormal, endNormal, { tubeRadius: 19 });
        clearBezierPointMarkers();
        return;
    }

    alert('请在模型表面上点击两个点！');
}
// 获取按钮元素并添加点击事件
document.getElementById('full-cube-btn').onclick = function() {
    currentMode = 'full';
    generatedPipes = [];
    generatedPipesNew = [];
    bezierPoints = [];
    updatePointDisplay();
    
    // 清空场景，只保留光源和坐标轴
    scene.children = scene.children.filter(child =>
        child instanceof THREE.Light 
    );
    
    const loader = new GLTFLoader();
    loader.load('basemodel/base.glb', gltf => {
        currentModel = gltf.scene.children[0];
        currentModel.traverse(child => {
            if (child.isMesh) {
                child.material = new THREE.MeshStandardMaterial({
                    color: currentColor,
                    metalness: 0.3,
                    roughness: 0.8,
                    flatShading: true,
                    side: THREE.DoubleSide,
                    transparent: false,
                    opacity: 1.0
                });
            }
        });
        scene.add(currentModel);
        currentModel.position.set(0, -24, 0);
        focusCameraOnModel(currentModel);
        generateSelectablePoints();
        // 始终显示可点击点
        selectableMarkersVisible = true;
        selectablePoints.forEach(p => p.marker.visible = true);

        // 保存原始模型用于恢复
        originalModel = currentModel.clone();
    });
};

executeCodeBtn.addEventListener('click', async () => {
    generatedPipes = []; // 重置管道记录
    generatedPipesNew = [];
    let code = codeInput.value.trim();
    let modelPath = 'basemodel/base.glb'; // 默认普通积木

    if (code.startsWith('H-')) {//1/2模式前缀
        useHalf = true;
        code = code.slice(2);
        currentMode = 'half';
        modelPath = 'basemodel/half.glb';
    } else if (code.startsWith('T-')) { //3/4模式前缀
        usetq = true;
        code = code.slice(2);
        currentMode = 'threequater';
        modelPath = 'basemodel/threequaters.glb';
    } else {
        currentMode = 'full'; // 普通编码自动切回full
        modelPath = 'basemodel/base.glb';
    }
    
    // 提取输入的编码字符
    let inputKeys = [];
    
    // 检查顺序是否一致
    let sortedKeys = inputKeys.slice().sort((a, b) => keysOrder.indexOf(a) - keysOrder.indexOf(b));
    if (inputKeys.length > 1 && inputKeys.join('') !== sortedKeys.join('')) {
        alert('积木编码错误！');
        return;
    }
    // 直接按固定段长（FIXED_ENCODE_LEN）解析 64 进制编码
    if (!code || code.length === 0) {
        alert('请输入编码');
        return;
    }
    // 尝试去掉常见分隔字符（空格、-、逗号等），只保留 BASE64_ALPHABET 中的字符
    const cleaned = code.split('').filter(ch => BASE64_ALPHABET.includes(ch)).join('');
    if (cleaned.length === 0) {
        alert('编码不包含有效字符');
        return;
    }
    if (cleaned.length % FIXED_ENCODE_LEN !== 0) {
        alert(`编码长度不正确：每段长度应为 ${FIXED_ENCODE_LEN}，当前有效字符数 ${cleaned.length}`);
        return;
    }
    // 使用清理后的编码继续（保证后续解析都是合法字符）
    code = cleaned;

    const loader = new GLTFLoader();
    loader.load(modelPath, async (gltf) => {
        // 清空场景
        scene.children = scene.children.filter(child => 
            child instanceof THREE.Light 
        );
        
        // 设置当前模型
        currentModel = gltf.scene.children[0];
        currentModel.traverse(child => {
            if (child.isMesh) {
                child.material = new THREE.MeshStandardMaterial({
                    color: currentColor,
                    metalness: 0.3,
                    roughness: 0.8
                });
            }
        });
        scene.add(currentModel);
        focusCameraOnModel(currentModel);
        
        if (currentMode === 'half') {
            generateHalfSelectablePoints();
        } else if (currentMode === 'threequater') {
            generate34SelectablePoints();
        } else {
            generateSelectablePoints();
        }
        // 默认隐藏所有可点击点
        selectableMarkersVisible = false;
        selectablePoints.forEach(p => p.marker.visible = false);

        // 保存原始模型用于恢复
        originalModel = currentModel.clone();
     {
        // 处理普通字符
            const segLen = FIXED_ENCODE_LEN;
    let idxSeg = 0;
    while (idxSeg + segLen <= code.length) {
        const seg = code.substr(idxSeg, segLen);
        const { startIndex, endIndex } = decodePipe64ToIndices(seg);
        const startCfg = selectablePoints[startIndex];
        const endCfg = selectablePoints[endIndex];
        if (startCfg && endCfg) {
            await generateBezierPipeAndCSG(
                startCfg.position.clone(),
                endCfg.position.clone(),
                startCfg.normal.clone(),
                endCfg.normal.clone()
            );
        } else {
            console.warn('无法解析编码段或索引越界', seg, startIndex, endIndex);
        }
        idxSeg += segLen;
        }
        }
    });
});

// 修改重置操作，使用当前颜色
document.getElementById('cancel-operation').onclick = function() {
    generatedPipes = []; 
    generatedPipesNew = [];
    scene.children = scene.children.filter(child =>
        child instanceof THREE.Light ||
        selectablePoints.some(p => p.marker === child)
    );
    // 恢复主模型，但使用当前颜色
    if (originalModel) {
        if (currentModel) scene.remove(currentModel);
        currentModel = originalModel.clone();
        // 应用当前颜色到克隆的模型
        currentModel.traverse(child => {
            if (child.isMesh) {
                child.material = new THREE.MeshStandardMaterial({
                    color: currentColor,
                    metalness: 0.3,
                    roughness: 0.8,
                    flatShading: true,
                    side: THREE.DoubleSide,
                    transparent: false,
                    opacity: 1.0
                });
            }
        });
        scene.add(currentModel);
        focusCameraOnModel(currentModel);
    }
    
    // 重新生成可点击点，保持当前可见性状态
    clearBezierPointMarkers();
    // 根据当前模式生成对应可点击点
    if (currentMode === 'half') {
        generateHalfSelectablePoints();
    } 
    else if(currentMode ==='threequater'){
        generate34SelectablePoints();
    }else {
        generateSelectablePoints();
    }
    if (selectableMarkersVisible) {
        selectablePoints.forEach(p => p.marker.visible = true);
    }
};

renderer.domElement.addEventListener('pointerdown', function (event) {
    if (currentModel) {
        onBezierCubeClick(event);
    }
});
let originalModel = null;

// 自动保存/导出相关状态
let autoSave = false;
let autoSaveInterval = null;
const AUTO_SAVE_PERIOD = 2000; // ms

// 导出当前模型为 GLB（ArrayBuffer）
function exportCurrentModelToGLB() {
    return new Promise((resolve, reject) => {
        const exporter = new GLTFExporter();
        const options = { binary: true, embedImages: true };
        const input = currentModel || scene;
        try {
            exporter.parse(input, async function (result) {
                try {
                    if (result instanceof ArrayBuffer) return resolve(result);
                    if (ArrayBuffer.isView(result)) {
                        const view = result;
                        const byteOffset = view.byteOffset || 0;
                        const byteLength = view.byteLength || view.length;
                        const buf = view.buffer.slice(byteOffset, byteOffset + byteLength);
                        return resolve(buf);
                    }
                    if (typeof Blob !== 'undefined' && result instanceof Blob) {
                        const ab = await result.arrayBuffer();
                        return resolve(ab);
                    }
                    if (result && typeof result === 'object' && result.buffer instanceof ArrayBuffer) {
                        const byteOffset = result.byteOffset || 0;
                        const byteLength = result.byteLength || result.buffer.byteLength - byteOffset;
                        return resolve(result.buffer.slice(byteOffset, byteOffset + byteLength));
                    }
                    if (result && typeof result === 'object') {
                        try {
                            const json = JSON.stringify(result);
                            const enc = new TextEncoder();
                            return resolve(enc.encode(json).buffer);
                        } catch (e) {
                        }
                    }

                    reject(new Error('导出 GLB 时未得到可识别的数据类型'));
                } catch (e) {
                    reject(e);
                }
            }, options);
        } catch (e) {
            reject(e);
        }
    });
}

// IndexedDB helpers 用于持久化 DirectoryHandle（如果浏览器支持）
function openHandleDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open('fs-handles', 1);
        req.onupgradeneeded = () => {
            req.result.createObjectStore('handles');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function storeDirectoryHandle(key, handle) {
    try {
        const db = await openHandleDB();
        const tx = db.transaction('handles', 'readwrite');
        tx.objectStore('handles').put(handle, key);
        await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = rej; });
        db.close();
        return true;
    } catch (e) {
        console.warn('无法存储句柄：', e);
        return false;
    }
}
// 回退：触发浏览器下载 GLB 文件
function downloadGLB(arrayBuffer, filename) {
    const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function sanitizeFileName(name) {
    return name.replace(/[^a-zA-Z0-9-_\.]/g, '_');
}

function getModelFileName() {
    // 使用按数值排序的编码来生成文件名
    let code = (generatedPipes && generatedPipes.length > 0) ? getSortedOldCodeString() : '';
    if (!code) {
        code = `${currentMode || 'model'}-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    }
    code = code.slice(0, 80);
    code = sanitizeFileName(code);
    return `${code}.glb`;
}

async function setEditedModelsParentDirectory() {
    if (!window.showDirectoryPicker) {
        alert('当前浏览器不支持目录选择 API');
        return;
    }
    try {
        const parent = await window.showDirectoryPicker();
        await storeDirectoryHandle('editedmodels-parent', parent);
        alert('已保存目录句柄为默认 editedmodels 父目录（后续自动保存将使用该目录，若浏览器保留权限）。');
    } catch (e) {
        console.warn('选择或存储目录时出错：', e);
        alert('目录选择被取消或保存失败。');
    }
}
window.setEditedModelsParentDirectory = setEditedModelsParentDirectory;

// 临时模型存储（IndexedDB）用于页面间传递 GLB 数据（editor -> build）
function openTempModelDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open('temp-models-db', 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('models')) db.createObjectStore('models');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function saveTempModel(name, arrayBuffer) {
    try {
        const db = await openTempModelDB();
        const tx = db.transaction('models', 'readwrite');
        const store = tx.objectStore('models');
        const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
        store.put(blob, name);
        await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = rej; });
        db.close();
        return true;
    } catch (e) {
        console.error('保存临时模型到 IndexedDB 失败：', e);
        return false;
    }
}

// 保存当前模型到临时存储并跳转到 build.html（用于将模型显示在 build 页面库中）
async function saveModelAndOpenBuild() {
    try {
        const buffer = await exportCurrentModelToGLB();
        const name = getModelFileName();
        const ok = await saveTempModel(name, buffer);
        if (!ok) {
            alert('保存临时模型失败，已降级为下载。');
            downloadGLB(buffer, name);
            return;
        }
        // 跳转到 build 页面，build 页面会从 IndexedDB 读取并显示临时模型
        window.location.href = 'build.html';
    } catch (e) {
        console.error('保存并跳转失败：', e);
        alert('导出或保存模型失败，控制台查看错误信息。');
    }
}
window.saveModelAndOpenBuild = saveModelAndOpenBuild;

// 绑定页面上可能存在的“保存模型并打开构建页面”按钮
const saveAndOpenBtn = document.getElementById('save-model-btn');
if (saveAndOpenBtn) saveAndOpenBtn.addEventListener('click', () => { saveModelAndOpenBuild(); });

// 切换自动保持（开启 -> 选择目录并开始定时写入；关闭 -> 停止）保存为 GLB 到 editedmodels
async function toggleAutoSave() {
    if (!autoSave) {
        // 启动自动保存到临时 IndexedDB（不再请求目录权限或保存到本地文件夹）
        try {
            // 先做一次保存验证
            const buffer = await exportCurrentModelToGLB();
            const name = getModelFileName();
            const ok = await saveTempModel(name, buffer);
            if (!ok) {
                // 回退为下载一份
                downloadGLB(buffer, name);
                alert('无法保存到临时存储，已下载 GLB 作为回退。');
                return;
            }

            autoSave = true;
            document.getElementById('toggle-auto-save-btn').textContent = '停止保存(GLB)';
            autoSaveInterval = setInterval(async () => {
                try {
                    const buf = await exportCurrentModelToGLB();
                    const nm = getModelFileName();
                    await saveTempModel(nm, buf);
                } catch (e) {
                    console.error('自动保存到临时存储失败，已停止自动保存：', e);
                    // 停止自动保存
                    if (autoSaveInterval) { clearInterval(autoSaveInterval); autoSaveInterval = null; }
                    autoSave = false;
                    document.getElementById('toggle-auto-save-btn').textContent = '保存模型(GLB)';
                    alert('自动保存失败，已停止自动保存。');
                }
            }, AUTO_SAVE_PERIOD);
            alert('已开启自动保存到临时模型库（IndexedDB）。保存文件可在 build 页面模型库中找到。');
        } catch (e) {
            console.error('启动自动保存失败：', e);
            alert('启动自动保存失败，控制台查看错误信息。');
        }
    } else {
        autoSave = false;
        if (autoSaveInterval) { clearInterval(autoSaveInterval); autoSaveInterval = null; }
        autoSaveHandle = null;
        document.getElementById('toggle-auto-save-btn').textContent = '保存模型(GLB)';
        alert('已停止自动保存到临时模型库。');
    }
}

const saveBtn = document.getElementById('toggle-auto-save-btn');
if (saveBtn) saveBtn.addEventListener('click', () => { toggleAutoSave(); });

document.getElementById('bezier-csg-btn').onclick = onBezierCSGButtonClick;

window.addEventListener('resize', onWindowResize);

async function initScene() {
    setupLights();
}
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
initScene();
animate();
const axisDisplay = document.createElement('div');
axisDisplay.id = 'axis-display';
axisDisplay.style.position = 'fixed';
axisDisplay.style.top = '35px';
axisDisplay.style.right = '300px';
axisDisplay.style.backgroundColor = 'rgba(255,255,255,0.7)';
axisDisplay.style.color = 'black';
axisDisplay.style.padding = '10px';
axisDisplay.style.borderRadius = '5px';
axisDisplay.style.zIndex = '102';
axisDisplay.style.border = '2px solid #6a089aff';
axisDisplay.style.boxShadow = '0 2px 4px rgba(0,0,0,0.2)';
axisDisplay.style.fontSize = '16px';
axisDisplay.innerHTML = `
    <b>坐标系：</b><br>
    <span style="color:#ff0000;">X轴</span> →<br>
    <span style="color:#00aa00;">Y轴</span> ↑<br>
    <span style="color:#0000ff;">Z轴</span> ⊙
`;
document.body.appendChild(axisDisplay);
document.getElementById('go-to-build-btn').addEventListener('click', () => {
    window.location.href = 'build.html';
});