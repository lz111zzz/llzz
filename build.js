import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f0f0);
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 3000);
// 网格配置常量
const GRID_COUNT = 12;// 网格每边数量
const CELL_SIZE = 48;// 单格边长（单位：世界坐标）
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio || 1);
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// 全局当前颜色（可调整）
let currentColor = 0xffa200;
let selectedMesh = null;
let transparencyController = {
    opacity: 1.0,
};
function makeStandardMaterial(color) {
    const material = new THREE.MeshStandardMaterial({
        color: color,
        metalness: 0.3,// 材质的金属感，0非金属，1完全金属
        roughness: 0.8,// 粗糙度，0光滑，1粗糙
        flatShading: true,
        side: THREE.FrontSide,
        transparent: true,
        opacity: transparencyController.opacity,
        depthWrite: transparencyController.opacity >= 1.0
    });
    
     return material;
}



// 初始相机位置
camera.position.set(0, 600, 400);
camera.lookAt(0, 0, 0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.addEventListener('change', function () {
    renderer.render(scene, camera);
});



// 使用当前相机到原点的初始距离作为最大距离，防止用户把视角缩得更小
const initialDistance = camera.position.length();
controls.maxDistance = initialDistance; // 不允许超过初始距离（禁止缩小视图）
controls.minDistance = 10; // 允许靠近的最小距离（可调整）
controls.enablePan = false; // 可选：禁用平移，避免意外移动视角
controls.enableDamping = false;
controls.dampingFactor = 0.05;
// 限制垂直旋转角度，防止看到地面以下
controls.minPolarAngle = 0; // 最小垂直角度（从上往下看）
controls.maxPolarAngle = Math.PI / 2; // 最大垂直角度（水平视角），防止看到地面以下

// 添加基础光照
const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(500, 1000, 1000);
    directionalLight.castShadow = true; 
    scene.add(directionalLight);
    
    const directionalLight2 = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight2.position.set(-1000, 800, -500);
    scene.add(directionalLight2);
 
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.4);
    rimLight.position.set(0, -1000, 0); 
    scene.add(rimLight);

    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;

// 说明：场景中使用了多盏方向光（directional lights）来获得更均匀的照明：
// - 第一盏作为主光源并开启阴影（castShadow = true）；
// - 第二盏和 rimLight 作为补光，减轻深色阴影并增强模型轮廓。
// 设置 shadow.mapSize 与 shadow.camera.near/far 可以提高阴影质量，但会增加显存开销。

function initGUI() {
    // 创建一个容器div来放置我们的控件
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '20px';
    container.style.top = '20px';
    container.style.zIndex = '1000';
    document.body.appendChild(container);
    
    // 创建正方形按钮
    const button = document.createElement('button');
    button.textContent = '透明度';
    button.style.width = '50px';
    button.style.height = '50px';
    button.style.backgroundColor = '#ffffff';
    button.style.border = '1px solid #cccccc';
    button.style.borderRadius = '4px';
    button.style.cursor = 'pointer';
    button.style.fontSize = '12px';
    button.style.fontWeight = 'bold';
    button.style.color = '#333333';
    button.style.display = 'block';
    container.appendChild(button);
    
    // 创建垂直滑块容器（初始隐藏）
    const sliderContainer = document.createElement('div');
    sliderContainer.style.width = '50px';
    sliderContainer.style.height = '150px';
    sliderContainer.style.backgroundColor = 'rgba(255, 255, 255, 0.9)';
    sliderContainer.style.border = '1px solid #cccccc';
    sliderContainer.style.borderRadius = '4px';
    sliderContainer.style.marginTop = '5px';
    sliderContainer.style.display = 'none';
    sliderContainer.style.flexDirection = 'column';
    sliderContainer.style.justifyContent = 'center';
    sliderContainer.style.alignItems = 'center';
    sliderContainer.style.padding = '10px 0';
    
    // 创建标签
    const label = document.createElement('span');
    label.style.fontSize = '12px';
    label.style.marginBottom = '5px';
    label.style.color = '#333333';
    label.style.whiteSpace = 'nowrap';
    
    // 创建垂直滑块（使用标准化方法）
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0.5';
    slider.max = '1';
    slider.step = '0.1';
    slider.value = transparencyController.opacity;
    slider.style.width = '100px';  // 交换宽高以实现垂直效果
    slider.style.height = '18px';
    slider.style.transform = 'rotate(-90deg)';
    slider.style.transformOrigin = 'center center';
    slider.style.backgroundColor = '#ffffff';
    slider.style.border = '1px solid #cccccc';
    slider.style.borderRadius = '4px';
    
    sliderContainer.appendChild(label);
    sliderContainer.appendChild(slider);
    container.appendChild(sliderContainer);
    
    // 点击按钮切换滑块显示/隐藏
    button.addEventListener('click', () => {
        if (sliderContainer.style.display === 'none') {
            sliderContainer.style.display = 'flex';
        } else {
            sliderContainer.style.display = 'none';
        }
    });
    
    // 滑块值变化时更新透明度
    slider.addEventListener('input', (e) => {
        transparencyController.opacity = parseFloat(e.target.value);
        updateTransparency();
    });
}

function updateTransparency() {
    // 更新所有模型的透明度
    Object.values(occupied).forEach(mesh => {
        mesh.traverse(child => {
            if (child.isMesh) {
                // 保存或更新原始透明度设置
                if (!child.userData.originalMaterialProps) {
                    child.userData.originalMaterialProps = {
                        transparent: child.material.transparent,
                        opacity: child.material.opacity
                    };
                }
                
                // 应用新的透明度值
                child.material.opacity = transparencyController.opacity;
                child.material.transparent = true;
                // 只有完全不透明时才写入深度缓冲区
                child.material.depthWrite = transparencyController.opacity >= 1.0;
            }
        });
    });
    
    renderer.render(scene, camera);
}
createModelPalette();
initGUI();
/**
 * 创建地面网格：由一个接收阴影的平面和一个 GridHelper 组成
 * @param {number} gridCount 网格数量（每边），默认 12
 * @param {number} cellSize 单个格子边长，默认 48
 * @returns {{plane: THREE.Mesh, grid: THREE.GridHelper}}
 */
function createGroundGrid(gridCount = 12, cellSize = 48) {
    const size = gridCount * cellSize;

    const planeGeo = new THREE.PlaneGeometry(size, size);
    const planeMat = new THREE.MeshPhongMaterial({ color: 0xffffff });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;

    const grid = new THREE.GridHelper(size, gridCount, 0x000000, 0x000000);
    grid.position.y = 0.01;

    return { plane, grid };
}

// 将 12x12 每格 48 的地面加入场景
const ground = createGroundGrid(GRID_COUNT, CELL_SIZE);
scene.add(ground.plane);
scene.add(ground.grid);
const LAYER_HEIGHT = CELL_SIZE; 
const MAX_LAYERS = 10; 
/**
 * 在指定格子内创建一个边长等于格子大小的正方体并加入场景
 * @param {number} col 列索引（从 0 开始）
 * @param {number} row 行索引（从 0 开始）
 * @param {number} gridCount 网格每边数量
 * @param {number} cellSize 单格边长
 * @param {number} color 立方体颜色（十六进制）
 * @param {number} layer 层数（从0开始）
 * @returns {THREE.Mesh} 返回创建的立方体 mesh
 */
async function createCellCube(col, row, gridCount = 12, cellSize = 48, color = 0xffa200, layer = 0) {
    const totalSize = gridCount * cellSize;
    const size = cellSize;
    
    // 计算格子中心位置（GridHelper 居中于原点）
    const start = -totalSize / 2;
    const x = start + (col + 0.5) * cellSize;
    const z = start + (row + 0.5) * cellSize;
    const y = layer * cellSize + size / 2; // 放在对应层之上，正好接触该层顶部
    
    return new Promise((resolve, reject) => {
        const loader = new GLTFLoader();
        loader.load('basemodel/base.glb', (gltf) => {
            const model = gltf.scene;
            
            // 设置模型位置
            model.position.set(x, y, z);
            
            // 标记为默认格子方块（非临时 GLB）
            model.userData.isCellCube = true;
            
            // 使模型可以投射阴影并应用标准材质
            model.traverse(child => {
    if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        // 应用标准材质
        child.material = makeStandardMaterial(color);
        
        // 保存原始属性
        if (!child.userData.originalMaterialProps) {
            child.userData.originalMaterialProps = {
                transparent: child.material.transparent,
                opacity: child.material.opacity
            };
        }
    }
});
            
            scene.add(model);
            resolve(model);
        }, undefined, (error) => {
            console.error('加载模型失败:', error);
            reject(error);
        });
    });
}

ground.grid.position.y = 0.05;
ground.grid.material.depthTest = false;
ground.grid.renderOrder = 0;   

// 用于放置检测的射线工具
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

// 记录已占用的格子，键格式 "col,row" -> mesh
const occupied = {};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function findOccupiedKeyByMesh(mesh) {
    // 支持传入子 Mesh，向上遍历 parent 查找属于 occupied 的根对象
    let cur = mesh;
    while (cur) {
        for (const k in occupied) {
            if (occupied[k] === cur) return k;
        }
        cur = cur.parent;
    }
    return null;
}

// --- 点击拾取并移动已放置模型的交互 ---
let pointerDownInfo = null; // {startX,startY,hitMesh,origKey}

renderer.domElement.addEventListener('pointerdown', function (e) {
    // 只处理左键
    if (e.button !== 0) return;
    
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    // 检测所有可交互的对象（包括已放置的模型和默认方块）
    const allObjects = [...Object.values(occupied)];
    if (allObjects.length === 0) {
        // 如果没有对象，隐藏旋转控件
        hideRotationControls();
        return;
    }
    const intersects = raycaster.intersectObjects(allObjects, true);
    if (intersects.length > 0) {
        const hit = intersects[0].object;
        const key = findOccupiedKeyByMesh(hit);
        if (key) {
            // 如果之前有选中的模型，取消高亮
            if (selectedMesh) {
                unhighlightMesh(selectedMesh);
                selectedMesh = null;
            }
            
            // 设置选中的模型并高亮显示
            selectedMesh = occupied[key];
            highlightMesh(selectedMesh);
            
            // 如果是已经拾起的模型，则不执行后续操作
            if (selectedMesh.userData.isPicked) return;
            
            // 拾起：获取根对象并从 occupied 中移除，进入移动状态
            delete occupied[key];

            // 保存根对象下所有 mesh 的材质原始属性并设为半透明预览
            selectedMesh.traverse(child => {
                if (child.isMesh) {
                    child.userData._orig = child.userData._orig || {};
                    child.userData._orig.opacity = child.material.opacity;
                    child.userData._orig.transparent = child.material.transparent;
                    child.material.transparent = true;
                    child.material.opacity = 0.6;
                }
            });
            selectedMesh.userData.isPicked = true;

            pointerDownInfo = {
                startX: e.clientX,
                startY: e.clientY,
                hitMesh: selectedMesh,
                origKey: key
            };

            // 禁止 OrbitControls 在拖动中的相机旋转
            if (typeof controls !== 'undefined') {
                controls.enabled = false;
            }
            // 显示抓取光标
            try { renderer.domElement.style.cursor = 'grabbing'; document.body.style.cursor = 'grabbing'; } catch (e) {}
        }
    } else {
        // 点击了空白区域，取消选中并隐藏旋转控件
        if (selectedMesh) {
            unhighlightMesh(selectedMesh);
            selectedMesh = null;
        }
        hideRotationControls();
    }
});
// 添加全局点击监听器来处理点击模型外部的情况
window.addEventListener('pointerdown', function(e) {
    // 检查点击目标是否为旋转控件或其子元素
    let target = e.target;
    let isClickingUIControls = false; // 添加这行来定义变量
    
    // 遍历目标元素及其父元素，检查是否点击了旋转控件
    while (target && target !== document.body) {
        if (target.id === 'rotation-controls' || 
            target.id === 'delete-btn' ||
            (target.parentNode && (target.parentNode.id === 'rotation-controls' || 
                                   target.parentNode.id === 'delete-btn'))) {
            isClickingUIControls = true;
            break;
        }
        target = target.parentNode;
    }
    
    // 检查点击是否在 canvas 外部且不是旋转控件
    if (e.target !== renderer.domElement && !isClickingUIControls) {
        // 点击了模型外部，隐藏旋转控件和删除按钮
        if (selectedMesh) {
            unhighlightMesh(selectedMesh);
            selectedMesh = null;
        }
        hideRotationControls();
        
        // 隐藏删除按钮
        if (deleteBtn) {
            deleteBtn.style.display = 'none';
        }
    }
}, true); // 使用捕获阶段确保先于其他处理程序执行
function highlightMesh(mesh) {
    mesh.traverse(child => {
        if (child.isMesh) {
            // 保存原始颜色
            if (!child.userData.originalEmissive) {
                child.userData.originalEmissive = child.material.emissive.clone();
            }
            // 设置发光颜色以实现高亮效果
            child.material.emissive.setHex(0x333333);
        }
    });
    // 显示删除按钮（如果存在）
    try {
        if (typeof deleteBtn !== 'undefined' && deleteBtn) deleteBtn.style.display = 'block';
    } catch (e) { /* 安全容错 */ }

    // 显示旋转控制（若函数可用）
    if (typeof showRotationControls === 'function') {
        try { showRotationControls(mesh); } catch (e) { console.warn('showRotationControls 调用失败：', e); }
    }
}
function unhighlightMesh(mesh) {
    mesh.traverse(child => {
        if (child.isMesh && child.userData.originalEmissive) {
            // 恢复原始发光颜色
            child.material.emissive.copy(child.userData.originalEmissive);
        }
    });
    
    // 隐藏删除按钮（如果存在）
    try {
        if (typeof deleteBtn !== 'undefined' && deleteBtn) deleteBtn.style.display = 'none';
    } catch (e) { }
}

// 修改 pointermove 事件中的放置逻辑
renderer.domElement.addEventListener('pointermove', function (e) {
    if (!pointerDownInfo || !pointerDownInfo.hitMesh) return;
    // 确保拖动时显示抓取光标
    try { renderer.domElement.style.cursor = 'grabbing'; document.body.style.cursor = 'grabbing'; } catch (e) {}
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const intersectPoint = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, intersectPoint)) {
        const totalSize = GRID_COUNT * CELL_SIZE;
        const start = -totalSize / 2;
        let col = Math.floor((intersectPoint.x - start) / CELL_SIZE);
        let row = Math.floor((intersectPoint.z - start) / CELL_SIZE);
        col = clamp(col, 0, GRID_COUNT - 1);
        row = clamp(row, 0, GRID_COUNT - 1);

        // 查找当前位置最高层（排除正在移动的模型）
        let layer = 0;
        for (let l = 0; l < MAX_LAYERS; l++) {
            const key = `${col},${row},${l}`;
            if (occupied[key] && key !== pointerDownInfo.origKey) {
                layer = l + 1;
            } else {
                break;
            }
        }
        
        const x = start + (col + 0.5) * CELL_SIZE;
        const z = start + (row + 0.5) * CELL_SIZE;
        const y = layer * LAYER_HEIGHT + (pointerDownInfo.hitMesh && pointerDownInfo.hitMesh.userData && pointerDownInfo.hitMesh.userData.isTempGLB ? 24 : (CELL_SIZE / 2));
        // hitMesh 是根对象（可能为单个 Mesh 或 GLTF 根），直接更新其位置
        pointerDownInfo.hitMesh.position.set(x, y, z);
        renderer.render(scene, camera);
    }
});

renderer.domElement.addEventListener('pointerup', function (e) {
    if (!pointerDownInfo || !pointerDownInfo.hitMesh) return;
    const mesh = pointerDownInfo.hitMesh;
    const isTempGLB = (mesh.userData && mesh.userData.isTempGLB);
    const defaultY = CELL_SIZE / 2;
    
    // 计算当前格子并放回 occupied（替换已有）
    const pos = mesh.position;
    const totalSize = GRID_COUNT * CELL_SIZE;
    const start = -totalSize / 2;
    let col = Math.floor((pos.x - start) / CELL_SIZE);
    let row = Math.floor((pos.z - start) / CELL_SIZE);
    col = clamp(col, 0, GRID_COUNT - 1);
    row = clamp(row, 0, GRID_COUNT - 1);
    
    // 计算当前层级
    const layer = Math.round((pos.y - defaultY) / LAYER_HEIGHT);
    const key = `${col},${row},${layer}`;

    // 如果目标格已有模型，移除（替换行为），否则放置
    if (occupied[key]) {
        scene.remove(occupied[key]);
        delete occupied[key];
    }
    // 恢复根对象下所有 mesh 的材质属性
    mesh.traverse(child => {
        if (child.isMesh) {
            if (child.userData._orig) {
                child.material.opacity = child.userData._orig.opacity;
                child.material.transparent = child.userData._orig.transparent;
                delete child.userData._orig;
            } else {
                child.material.opacity = 1.0;
                child.material.transparent = false;
            }
            // 恢复原始发光颜色
            if (child.userData.originalEmissive) {
                child.material.emissive.copy(child.userData.originalEmissive);
            }
        }
    });
    mesh.userData.isPicked = false;
    occupied[key] = mesh;

    // 设置为选中状态并高亮显示
    selectedMesh = mesh;
    highlightMesh(selectedMesh);

    pointerDownInfo = null;
    if (typeof controls !== 'undefined') controls.enabled = true;
    // 恢复光标
    try { renderer.domElement.style.cursor = 'default'; document.body.style.cursor = 'default'; } catch (e) {}
    renderer.render(scene, camera);
});

function createModelPalette() {
    const style = document.createElement('style');
    style.textContent = `
    #model-palette { position: fixed; left: 0; right: 0; bottom: 0; height: 90px; background: #f3f3f3; border-top: 1px solid #ccc; display: flex; align-items: center; padding: 10px; box-sizing: border-box; z-index: 1000; }
    .palette-item { width: 72px; height: 72px; margin-right: 12px; display: flex; align-items: center; justify-content: center; cursor: grab; }
    .thumb-cube { width: 48px; height: 48px; border:1px solid #333; box-shadow: 0 2px 4px rgba(0,0,0,0.2); background-size: auto; background-repeat: no-repeat; background-position: 0 0; display: block; }
    `;
    document.head.appendChild(style);

    const palette = document.createElement('div');
    palette.id = 'model-palette';

    const item = document.createElement('div');
    item.className = 'palette-item';
    item.draggable = true;
    item.dataset.model = 'cube';

    // 使用 div 背景显示精灵图的子区域
    const thumb = document.createElement('div');
    thumb.className = 'thumb-cube';
    thumb.style.backgroundImage = 'url("img/sprites.png")';
    thumb.dataset.spriteX = '350'; // 子区域左上角 x 偏移（像素）
    thumb.dataset.spriteY = '900'; // 子区域左上角 y 偏移（像素）
    thumb.style.backgroundPosition = `-${thumb.dataset.spriteX}px -${thumb.dataset.spriteY}px`;
    item.appendChild(thumb);
    palette.appendChild(item);
    document.body.appendChild(palette);
    const sheetW = 632;      // 精灵整图宽（替换为 img/sprites.png 的真实宽）
    const sheetH = 750;      // 精灵整图高（替换为真实高）
    const frameW = 48;       // 想要显示的子帧宽
    const frameH = 48;       // 想要显示的子帧高
    const frameX = 128;        // 子帧在整图中的 x 偏移（像素）
    const frameY = 426;        // 子帧在整图中的 y 偏移（像素）

    thumb.style.width = frameW + 'px';       // 缩略图显示窗口宽
    thumb.style.height = frameH + 'px';      // 缩略图显示窗口高
    thumb.style.backgroundSize = `${sheetW}px ${sheetH}px`;
    thumb.style.backgroundPosition = `-${frameX}px -${frameY}px`;


    item.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', 'cube');
        // 隐藏浏览器默认拖拽影像（使用透明图）
        try {
            const img = new Image();
            img.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVQYGWNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=';
            e.dataTransfer.setDragImage(img, 0, 0);
        } catch (err) { }

        // 创建一个半透明的预览立方体，随鼠标在场景上移动
        if (!window.__previewMesh) {
            const geo = new THREE.BoxGeometry(CELL_SIZE, CELL_SIZE, CELL_SIZE);
            const mat = new THREE.MeshPhongMaterial({ color: 0x92928b, opacity: 0.6, transparent: true });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.userData.isPreview = true;
            mesh.visible = false;
            scene.add(mesh);
            window.__previewMesh = mesh;
        }
        window.__isDraggingModel = true;
        // 标记当前拖拽类型为默认方块
        window.__draggingModelType = 'cube';
        // 禁用 OrbitControls 并显示抓取光标
        try { if (typeof controls !== 'undefined') controls.enabled = false; renderer.domElement.style.cursor = 'grabbing'; document.body.style.cursor = 'grabbing'; } catch (e) {}
    });
    item.addEventListener('dragend', (e) => {
        // 清理预览
        window.__isDraggingModel = false;
        window.__draggingModelType = null;
        // 恢复 OrbitControls 并重置光标
        try { if (typeof controls !== 'undefined') controls.enabled = true; renderer.domElement.style.cursor = 'default'; document.body.style.cursor = 'default'; } catch (e) {}
        if (window.__previewMesh) {
            scene.remove(window.__previewMesh);
            window.__previewMesh.geometry.dispose();
            window.__previewMesh.material.dispose();
            window.__previewMesh = null;
        }
        renderer.render(scene, camera);
    });
    const editedModels = [
        { name: 'THER1E.glb', spriteX: 394, spriteY: 342 },
        { name: '8P6696PnD.glb', spriteX: 543, spriteY: 266.5 },
        { name: 'THE8P6R1E.glb', spriteX: 493, spriteY: 409.5 },
        { name: 'TP6R1E.glb', spriteX: 165, spriteY: 583.5 },
        { name: '8fBR1E.glb', spriteX: 270, spriteY: 456.5 },
        { name: 'pGEQ96.glb', spriteX: 264, spriteY: 613.5 },
        { name: 'R168fB.glb', spriteX: 370, spriteY: 498.5 }
        // 可以继续添加更多模型
    ];

    // 为每个编辑模型创建调色板项
    editedModels.forEach(modelInfo => {
        const modelItem = document.createElement('div');
        modelItem.className = 'palette-item';
        modelItem.draggable = true;
        modelItem.dataset.model = modelInfo.name;

        // 使用精灵图显示模型缩略图
        const modelThumb = document.createElement('div');
        modelThumb.className = 'thumb-cube';
        modelThumb.style.backgroundImage = 'url("img/sprites.png")';
        modelThumb.style.backgroundPosition = `-${modelInfo.spriteX}px -${modelInfo.spriteY}px`;
        modelThumb.style.backgroundSize = `${sheetW}px ${sheetH}px`;
        
        modelItem.appendChild(modelThumb);
        palette.appendChild(modelItem);

        modelItem.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', `glb:${modelInfo.name}`);
            try {
                const img = new Image();
                img.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVQYGWNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=';
                e.dataTransfer.setDragImage(img, 0, 0);
            } catch (err) {}
            
            window.__isDraggingModel = true;
            window.__draggingModelType = 'glb';
            // 禁用 OrbitControls 并显示抓取光标
            try { 
                if (typeof controls !== 'undefined') controls.enabled = false; 
                renderer.domElement.style.cursor = 'grabbing'; 
                document.body.style.cursor = 'grabbing'; 
            } catch (e) {}

            if (!window.__previewMesh) {
                const geo = new THREE.BoxGeometry(CELL_SIZE, CELL_SIZE, CELL_SIZE);
                const mat = new THREE.MeshPhongMaterial({ color: 0x92928b, opacity: 0.6, transparent: true });
                const mesh = new THREE.Mesh(geo, mat);
                mesh.userData.isPreview = true;
                mesh.visible = false;
                scene.add(mesh);
                window.__previewMesh = mesh;
            }
        });

        modelItem.addEventListener('dragend', (e) => {
            window.__isDraggingModel = false;
            window.__draggingModelType = null;
            // 恢复 OrbitControls 并重置光标
            try { 
                if (typeof controls !== 'undefined') controls.enabled = true; 
                renderer.domElement.style.cursor = 'default'; 
                document.body.style.cursor = 'default'; 
            } catch (e) {}
            
            if (window.__previewMesh) {
                scene.remove(window.__previewMesh);
                window.__previewMesh.geometry.dispose();
                window.__previewMesh.material.dispose();
                window.__previewMesh = null;
            }
            renderer.render(scene, camera);
        });
    });

    document.body.appendChild(palette);
    loadTempModelsToPalette(palette);
}

createModelPalette();

// IndexedDB helpers to read temporary models saved by editor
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

async function listTempModels() {
    try {
        const db = await openTempModelDB();
        const tx = db.transaction('models', 'readonly');
        const store = tx.objectStore('models');
        const req = store.getAllKeys();
        const keys = await new Promise((res, rej) => {
            req.onsuccess = () => res(req.result);
            req.onerror = () => rej(req.error);
        });
        db.close();
        return keys || [];
    } catch (e) {
        console.warn('读取临时模型列表失败：', e);
        return [];
    }
}

async function getTempModelBlob(name) {
    try {
        const db = await openTempModelDB();
        const tx = db.transaction('models', 'readonly');
        const store = tx.objectStore('models');
        const req = store.get(name);
        const blob = await new Promise((res, rej) => {
            req.onsuccess = () => res(req.result);
            req.onerror = () => rej(req.error);
        });
        db.close();
        return blob || null;
    } catch (e) {
        console.warn('读取临时模型失败：', e);
        return null;
    }
}
function createThumbnailRenderer() {
    const thumbnailScene = new THREE.Scene();
    thumbnailScene.background = new THREE.Color(0xf0f0f0);
    
    const thumbnailCamera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
    thumbnailCamera.position.set(2, 2, 2);
    thumbnailCamera.lookAt(0, 0, 0);
    
    const thumbnailRenderer = new THREE.WebGLRenderer({ 
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true // 重要：允许读取canvas内容
    });
    thumbnailRenderer.setSize(128, 128); // 缩略图尺寸
    thumbnailRenderer.setPixelRatio(1);
    
    // 添加光源
    const light1 = new THREE.DirectionalLight(0xffffff, 1);
    light1.position.set(1, 1, 1);
    thumbnailScene.add(light1);
    
    const light2 = new THREE.AmbientLight(0xffffff, 0.5);
    thumbnailScene.add(light2);
    
    return { thumbnailScene, thumbnailCamera, thumbnailRenderer };
}

// 创建全局缩略图渲染器
const thumbnailSystem = createThumbnailRenderer();
async function loadTempModelsToPalette(palette) {
    const keys = await listTempModels();
    if (!keys || keys.length === 0) return;
    
    for (const name of keys) {
        const item = document.createElement('div');
        item.className = 'palette-item';
        item.draggable = true;
        item.dataset.glbName = name;

        // 创建容器用于显示缩略图或加载占位符
        const thumbContainer = document.createElement('div');
        thumbContainer.style.width = '72px';
        thumbContainer.style.height = '72px';
        thumbContainer.style.display = 'flex';
        thumbContainer.style.alignItems = 'center';
        thumbContainer.style.justifyContent = 'center';
        thumbContainer.style.border = '1px solid #666';
        thumbContainer.style.background = '#fff';
        thumbContainer.style.position = 'relative';

        // 创建缩略图img元素
        const thumbImg = document.createElement('img');
        thumbImg.style.width = '64px';
        thumbImg.style.height = '64px';
        thumbImg.style.objectFit = 'contain';
        thumbImg.style.display = 'none';
        
        // 创建加载指示器
        const loadingIndicator = document.createElement('div');
        loadingIndicator.textContent = '生成预览...';
        loadingIndicator.style.fontSize = '10px';
        loadingIndicator.style.textAlign = 'center';
        loadingIndicator.style.color = '#666';
        
        thumbContainer.appendChild(thumbImg);
        thumbContainer.appendChild(loadingIndicator);
        item.appendChild(thumbContainer);

        // 创建模型名称标签
         const label = document.createElement('div');
        label.style.position = 'absolute';
        label.style.bottom = '2px';
        label.style.left = '0';
        label.style.right = '0';
        label.style.fontSize = '10px';
        label.style.textAlign = 'center';
        label.style.color = '#333';
        label.style.backgroundColor = 'rgba(255,255,200,0.7)';
        const displayName = name.endsWith('.glb') ? name.slice(0, -4) : name;
        label.textContent = displayName.length > 12 ? displayName.substring(0, 12) + '...' : displayName;
        thumbContainer.appendChild(label);

        item.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', `glb:${name}`);
            try {
                const img = new Image(); 
                img.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVQYGWNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=';
                e.dataTransfer.setDragImage(img, 0, 0);
            } catch (err) {}
            window.__isDraggingModel = true;
            window.__draggingModelType = 'glb';
            // 禁用 OrbitControls 并显示抓取光标
            try { if (typeof controls !== 'undefined') controls.enabled = false; renderer.domElement.style.cursor = 'grabbing'; document.body.style.cursor = 'grabbing'; } catch (e) {}

            if (!window.__previewMesh) {
                const geo = new THREE.BoxGeometry(CELL_SIZE, CELL_SIZE, CELL_SIZE);
                const mat = new THREE.MeshPhongMaterial({ color: 0x92928b, opacity: 0.6, transparent: true });
                const mesh = new THREE.Mesh(geo, mat);
                mesh.userData.isPreview = true;
                mesh.visible = false;
                scene.add(mesh);
                window.__previewMesh = mesh;
            }
        });
        
        item.addEventListener('dragend', (e) => {
            window.__isDraggingModel = false;
            window.__draggingModelType = null;
            // 恢复 OrbitControls 并重置光标
            try { if (typeof controls !== 'undefined') controls.enabled = true; renderer.domElement.style.cursor = 'default'; document.body.style.cursor = 'default'; } catch (e) {}
            if (window.__previewMesh) {
                scene.remove(window.__previewMesh);
                window.__previewMesh.geometry.dispose();
                window.__previewMesh.material.dispose();
                window.__previewMesh = null;
            }
            renderer.render(scene, camera);
        });

        palette.appendChild(item);

        // 异步生成缩略图
        generateModelThumbnail(name, thumbImg, loadingIndicator);
    }
}

async function generateModelThumbnail(modelName, imgElement, loadingElement) {
    try {
        const blob = await getTempModelBlob(modelName);
        if (!blob) {
            throw new Error('无法获取模型数据');
        }

        const url = URL.createObjectURL(blob);
        const loader = new GLTFLoader();
        
        // 加载模型并生成缩略图
        loader.load(url, (gltf) => {
            const model = gltf.scene;
            
            // 创建专门用于缩略图渲染的材质
            const thumbnailMaterial = new THREE.MeshStandardMaterial({
                color: 0xffa200, // 使用默认颜色
                metalness: 0.3,
                roughness: 0.8,
                side: THREE.FrontSide // 只渲染正面
            });
            
            // 替换模型材质为缩略图专用材质
            model.traverse(child => {
                if (child.isMesh) {
                    child.material = thumbnailMaterial;
                }
            });
            
            // 将模型添加到缩略图场景
            thumbnailSystem.thumbnailScene.add(model);
            
            // 调整模型位置和大小
            const box = new THREE.Box3().setFromObject(model);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z);
            const scale = 1.5 / maxDim;
            
            model.scale.set(scale, scale, scale);
            model.position.copy(center.multiplyScalar(-scale));
            
            // 渲染缩略图
            thumbnailSystem.thumbnailRenderer.render(
                thumbnailSystem.thumbnailScene, 
                thumbnailSystem.thumbnailCamera
            );
            
            // 获取渲染结果并设置为img src
            const dataUrl = thumbnailSystem.thumbnailRenderer.domElement.toDataURL('image/png');
            imgElement.src = dataUrl;
            imgElement.style.display = 'block';
            loadingElement.style.display = 'none';
            
            // 清理场景
            thumbnailSystem.thumbnailScene.remove(model);
            
            URL.revokeObjectURL(url);
        }, undefined, (error) => {
            console.error('加载模型失败:', error);
            loadingElement.textContent = '预览失败';
            URL.revokeObjectURL(url);
        });
    } catch (error) {
        console.error('生成缩略图失败:', error);
        loadingElement.textContent = '预览失败';
    }
}
// 拖拽到画布上时允许放置
renderer.domElement.addEventListener('dragover', function (e) {
    e.preventDefault();
    // 如果正在拖拽模型，更新预览立方体的位置（贴合格子中心）
    if (window.__isDraggingModel && window.__previewMesh) {
        const rect = renderer.domElement.getBoundingClientRect();
        const clientX = e.clientX;
        const clientY = e.clientY;
        mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const intersectPoint = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(plane, intersectPoint)) {
            const totalSize = GRID_COUNT * CELL_SIZE;
            const start = -totalSize / 2;
            let col = Math.floor((intersectPoint.x - start) / CELL_SIZE);
            let row = Math.floor((intersectPoint.z - start) / CELL_SIZE);
            col = clamp(col, 0, GRID_COUNT - 1);
            row = clamp(row, 0, GRID_COUNT - 1);

            // 查找当前位置最高层
            let layer = 0;
            for (let l = 0; l < MAX_LAYERS; l++) {
                const key = `${col},${row},${l}`;
                if (occupied[key]) {
                    layer = l + 1;
                } else {
                    break;
                }
            }
            
            const x = start + (col + 0.5) * CELL_SIZE;
            const z = start + (row + 0.5) * CELL_SIZE;
            const y = layer * LAYER_HEIGHT + (CELL_SIZE / 2);
            window.__previewMesh.position.set(x, y, z);
            window.__previewMesh.visible = true;
            renderer.render(scene, camera);
        }
    }
});

// 在 drop 事件处理器中修改处理逻辑
renderer.domElement.addEventListener('drop', function (e) {
    e.preventDefault();
    const model = e.dataTransfer.getData('text/plain');
    if (!model) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const clientX = e.clientX;
    const clientY = e.clientY;
    mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    // 与地面平面 (y=0) 相交
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const intersectPoint = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, intersectPoint)) {
        const totalSize = GRID_COUNT * CELL_SIZE;
        const start = -totalSize / 2;
        let col = Math.floor((intersectPoint.x - start) / CELL_SIZE);
        let row = Math.floor((intersectPoint.z - start) / CELL_SIZE);
        col = clamp(col, 0, GRID_COUNT - 1);
        row = clamp(row, 0, GRID_COUNT - 1);

        // 修改此处以支持多层放置
        // 先查找当前位置最高层
        let layer = 0;
        for (let l = 0; l < MAX_LAYERS; l++) {
            const key = `${col},${row},${l}`;
            if (occupied[key]) {
                layer = l + 1;
            } else {
                break;
            }
        }
        
        // 限制最大层数
        if (layer >= MAX_LAYERS) {
            console.warn('已达到最大层数限制');
            return;
        }
        
        const key = `${col},${row},${layer}`;

        // 如果已有模型，先移除（换成新放置）
        if (occupied[key]) {
            scene.remove(occupied[key]);
            delete occupied[key];
        }

        // 如果拖拽的是临时 GLB（格式 glb:<name>），从 IndexedDB 读取并加载
        if (model.startsWith('glb:')) {
    const name = model.slice(4);
    
    // 检查是否为预设的编辑模型（在 editedModels 数组中定义的模型）
    const editedModels = [
        'THER1E.glb', '8P6696PnD.glb', 'THE8P6R1E.glb', 
        'TP6R1E.glb', '8fBR1E.glb', 'pGEQ96.glb', 'R168fB.glb'
    ];
    
    if (editedModels.includes(name)) {
        // 这些是预先准备好的编辑模型，从 editedmodels 目录加载
        const loader = new GLTFLoader();
        loader.load(`editedmodels/${name}`, (gltf) => {
            const obj = gltf.scene;
            // 放置到格子中心和对应层级高度
            const x = start + (col + 0.5) * CELL_SIZE;
            const z = start + (row + 0.5) * CELL_SIZE;
            const y = layer * LAYER_HEIGHT + (CELL_SIZE / 2); // 根据层级设置Y坐标
            
            // 标记为临时 GLB
            obj.userData.isTempGLB = true;
            obj.position.set(x, y, z);
            
            // 使其可以投射/接收阴影（若包含 mesh）并统一材质风格为 MeshStandardMaterial
           obj.traverse(child => {
    if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        try { 
            if (child.material && child.material.dispose) child.material.dispose(); 
        } catch (e) {}
        child.material = makeStandardMaterial(currentColor);
        
        // 保存原始属性
        if (!child.userData.originalMaterialProps) {
            child.userData.originalMaterialProps = {
                transparent: child.material.transparent,
                opacity: child.material.opacity
            };
        }
    }
});

    scene.add(obj);
    occupied[key] = obj;
    renderer.render(scene, camera);
}, undefined, (err) => {
    console.error(`加载外部 GLB 失败 (${name})：`, err);
});
    } else {
        // 处理真正的临时模型（存储在 IndexedDB 中的用户自定义模型）
        getTempModelBlob(name).then(blob => {
            if (!blob) {
                alert('未能找到临时模型：' + name);
                return;
            }
            const url = URL.createObjectURL(blob);
            const loader = new GLTFLoader();
            loader.load(url, (gltf) => {
                const obj = gltf.scene;
                // 放置到格子中心和对应层级高度
                const x = start + (col + 0.5) * CELL_SIZE;
                const z = start + (row + 0.5) * CELL_SIZE;
                const y = layer * LAYER_HEIGHT + (CELL_SIZE / 2); // 根据层级设置Y坐标
                
                // 标记为临时 GLB
                obj.userData.isTempGLB = true;
                obj.position.set(x, y, z);
                
                // 使其可以投射/接收阴影（若包含 mesh）并统一材质风格为 MeshStandardMaterial
                obj.traverse(child => {
        if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            try { 
                if (child.material && child.material.dispose) child.material.dispose(); 
            } catch (e) {}
            child.material = makeStandardMaterial(currentColor);
            
            // 应用当前的透明度设置
            if (transparencyController.enableTransparency) {
                child.material.transparent = true;
                child.material.opacity = transparencyController.opacity;
                child.material.depthWrite = false;
            }
        }
    });

    scene.add(obj);
    occupied[key] = obj;
    renderer.render(scene, camera);
    URL.revokeObjectURL(url);
}, undefined, (err) => {
    console.error('加载临时 GLB 失败：', err);
    URL.revokeObjectURL(url);
});

        });
    }


        } else {
            // 创建并放置（实体）默认方块
            createCellCube(col, row, GRID_COUNT, CELL_SIZE, 0xffa200, layer).then(placed => {
                occupied[key] = placed;
                renderer.render(scene, camera);
            }).catch(error => {
                console.error('创建模型失败:', error);
            });
        }

        // 清理掉预览
        window.__isDraggingModel = false;
        window.__draggingModelType = null;
        if (window.__previewMesh) {
            scene.remove(window.__previewMesh);
            window.__previewMesh.geometry.dispose();
            window.__previewMesh.material.dispose();
            window.__previewMesh = null;
        }

        // 恢复 OrbitControls 并重置光标（以防在拖拽过程中未恢复）
        try { if (typeof controls !== 'undefined') controls.enabled = true; renderer.domElement.style.cursor = 'default'; document.body.style.cursor = 'default'; } catch (e) {}

        renderer.render(scene, camera);
    }
});
function deleteSelectedMesh() {
    if (!selectedMesh) return;
    
    // 找到模型在 occupied 中的键值
    const key = findOccupiedKeyByMesh(selectedMesh);
    if (key) {
        // 从场景中移除模型
        scene.remove(selectedMesh);
        
        // 从 occupied 对象中删除记录
        delete occupied[key];
        
        // 释放几何体和材质资源
        selectedMesh.traverse(child => {
            if (child.isMesh) {
                child.geometry.dispose();
                child.material.dispose();
            }
        });
    }
    
    // 取消选中状态
    selectedMesh = null;
    
    // 隐藏按钮
    deleteBtn.style.display = 'none';
    hideRotationControls();
    
    // 重新渲染场景
    renderer.render(scene, camera);
}
// 当拖拽在外部结束（例如放在非目标上），也移除预览
window.addEventListener('dragend', function () {
    window.__isDraggingModel = false;
    window.__draggingModelType = null;
    if (window.__previewMesh) {
        scene.remove(window.__previewMesh);
        window.__previewMesh.geometry.dispose();
        window.__previewMesh.material.dispose();
        window.__previewMesh = null;
    }
    // 恢复 OrbitControls 并重置光标
    try { if (typeof controls !== 'undefined') controls.enabled = true; renderer.domElement.style.cursor = 'default'; document.body.style.cursor = 'default'; } catch (e) {}
    renderer.render(scene, camera);
});

window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.render(scene, camera);
});
renderer.render(scene, camera);
// 确保页面上有一个删除按钮；如果没有则创建一个用于 UI 操作
let deleteBtn = document.getElementById('delete-btn');
if (!deleteBtn) {
    deleteBtn = document.createElement('button');
    deleteBtn.id = 'delete-btn';
    deleteBtn.textContent = '删除';
    deleteBtn.style.position = 'fixed';
    deleteBtn.style.left = '140px';
    deleteBtn.style.top = '120px';
    deleteBtn.style.zIndex = '1000';
    deleteBtn.style.display = 'none';
    document.body.appendChild(deleteBtn);
}

// 监听删除按钮点击事件（存在则注册）
if (deleteBtn) {
    deleteBtn.addEventListener('click', () => {
        if (selectedMesh) {
            deleteSelectedMesh();
        }
    });
}

// --- 旋转控件 UI 实现 ---
let rotationControlsContainer = null;
let rotationTarget = null; // 当前要操作的 mesh
let rotationAnimation = null; // 当前正在执行的旋转动画（可取消）
// 说明：createRotationControlsUI 创建一个放置在页面上的旋转控制面板（由若干按钮组成），
// 这些按钮在用户点击时会触发对当前选中 `rotationTarget` 的 90° 分步旋转（通过 animateRotation 实现平滑动画）。
// UI 是以 DOM 元素的形式插入到页面中的，便于手工样式定制与图标替换。
function createRotationControlsUI() {
    if (rotationControlsContainer) return rotationControlsContainer;
    
    const cont = document.createElement('div');
    cont.id = 'rotation-controls';
    cont.style.position = 'fixed';
    cont.style.zIndex = '1000';
    cont.style.display = 'none';
    cont.style.width = '120px';
    cont.style.height = '120px';
    cont.style.pointerEvents = 'none';

    // 创建6个旋转按钮，按圆形布局排列
    const buttons = [
        { id: 'btnXUp',    axis: 'x', dir: 'positive', text: 'X ↑ 90°',     pos: 'top' },
        { id: 'btnYLeft',  axis: 'y', dir: 'negative', text: 'Y ← 90°',     pos: 'top-left' },
        { id: 'btnZRight', axis: 'z', dir: 'negative', text: 'Z ← 90°',     pos: 'bottom-right' },
        { id: 'btnXDown',  axis: 'x', dir: 'negative', text: '90° ↓ X',     pos: 'bottom' },
        { id: 'btnZLeft',  axis: 'z', dir: 'positive', text: '90° → Z',     pos: 'bottom-left' },
        { id: 'btnYRight', axis: 'y', dir: 'positive', text: '90° → Y',     pos: 'top-right' }
    ];

    buttons.forEach(btnConfig => {
        const btn = document.createElement('div');
        btn.id = btnConfig.id;
        btn.className = 'rotation-btn';
        btn.style.position = 'absolute';
        btn.style.width = '36px';
        btn.style.height = '36px';
        btn.style.backgroundImage = 'url("img/sprites.png")';
        
        btn.style.cursor = 'pointer';
        btn.style.backgroundSize = '522px 652px';
        btn.title = btnConfig.text;
        btn.style.pointerEvents = 'auto';
        
        // 添加鼠标悬停效果
        btn.style.transition = 'transform 0.2s, opacity 0.2s';
        btn.addEventListener('mouseenter', function() {
        this.style.transform = 'scale(1.1)';
        this.style.opacity = '0.8';
        });
    
        btn.addEventListener('mouseleave', function() {
        this.style.transform = 'scale(1)';
        this.style.opacity = '1';
        });
        // 根据位置设置CSS定位
        switch(btnConfig.pos) {
            case 'top':
                btn.style.top = '-50px';
                btn.style.left = '42px';
                btn.style.backgroundPosition = '-448px -801px';
                break;
            case 'top-right':
                btn.style.top = '-5px';
                btn.style.right = '-20px';
                btn.style.width = '34px';
                btn.style.backgroundPosition = '-1010.5px -841px';
                break;
            case 'bottom-right':
                btn.style.bottom = '-5px';
                btn.style.right = '-20px';
                btn.style.backgroundPosition = '-821px -1210.5px';
                break;
            case 'bottom':
                btn.style.bottom = '-50px';
                btn.style.left = '42px';
                btn.style.backgroundPosition = '-451px -973px';
                break;
            case 'bottom-left':
                btn.style.bottom = '-5px';
                btn.style.left = '-20px';
                btn.style.backgroundPosition = '-821px -1174px';
                break;
            case 'top-left':
                btn.style.top = '-5px';
                btn.style.left = '-20px';
                btn.style.width = '34px';
                btn.style.backgroundPosition = '-1010px -805px';
                break;
        }

        btn.addEventListener('click', () => {
            if (!rotationTarget) return;
            const angle = btnConfig.dir === 'positive' ? Math.PI / 2 : -Math.PI / 2;
            // 如果已有动画在进行，先取消它
            if (rotationAnimation && rotationAnimation.cancel) rotationAnimation.cancel();
            rotationAnimation = animateRotation(rotationTarget, btnConfig.axis, angle, 400);
        });

        cont.appendChild(btn);
    });

    document.body.appendChild(cont);
    rotationControlsContainer = cont;
    return cont;
}

function normalizeRotation(obj, axis) {
    // 将指定轴的角度规范到 0..2PI 并四舍五入到 90 度步进，便于保持整洁
    if (!obj || !axis) return;
    const step = Math.PI / 2;
    let v = obj.rotation[axis] % (Math.PI * 2);
    if (v < 0) v += Math.PI * 2;
    const rounded = Math.round(v / step) * step;
    obj.rotation[axis] = rounded;
}


function animateRotation(obj, axis, deltaAngle, duration = 400) {
    if (!obj || !axis) return null;
    const start = performance.now();
    const from = obj.rotation[axis];
    const to = from + deltaAngle;
    let cancelled = false;

    // 高亮配置
    const highlightColor = new THREE.Color(0xffcc33);
    const highlightScale = 1.02; // 缩小放大幅度，减少视觉冲击

    // 收集 mesh 与原始缩放状态
    const meshes = [];
    obj.traverse(c => { if (c.isMesh) meshes.push(c); });
    const originalScale = obj.scale.clone();

    // 为避免直接修改原有材质导致副作用，创建一组临时高亮叠加网格（MeshBasicMaterial，additive）
    const highlightMeshes = [];
    const highlightOpacityPeak = 0.23; // 最高透明度（较弱）
    for (const m of meshes) {
        try {
            const overlayMat = new THREE.MeshBasicMaterial({
                color: highlightColor,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthTest: false,
                depthWrite: false
            });
            const overlay = new THREE.Mesh(m.geometry, overlayMat);
            // 把 overlay 添加为与原 mesh 同层级的子对象，跟随变换
            overlay.matrixAutoUpdate = false;
            overlay.applyMatrix4(m.matrixWorld);
            overlay.renderOrder = 999;
            scene.add(overlay);
            highlightMeshes.push({ overlay, material: overlayMat, parent: m });
        } catch (e) {
            // 如果 geometry 克隆失败则跳过该网格
            console.warn('创建高亮 overlay 失败：', e);
        }
    }

    const easeOutBack = t => {
        const c1 = 1.70158;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    };

    let restored = false;
    function restoreVisuals() {
        if (restored) return;
        restored = true;
        // 恢复缩放
        obj.scale.copy(originalScale);
        // 移除并释放 highlight overlays
        for (const entry of highlightMeshes) {
            try {
                if (entry.material) entry.material.dispose();
                if (entry.overlay) scene.remove(entry.overlay);
            } catch (e) {}
        }
        highlightMeshes.length = 0;
        renderer.render(scene, camera);
    }

    let rafId = null;
    function frame(now) {
        if (cancelled) {
            restoreVisuals();
            if (rafId) cancelAnimationFrame(rafId);
            rotationAnimation = null;
            return;
        }
        const elapsed = now - start;
        const t = Math.min(1, Math.max(0, elapsed / duration));
        const eased = easeOutBack(t);

        // 旋转插值
        obj.rotation[axis] = from + (to - from) * eased;

        // 缩放（使用正弦曲线在中间达到峰值）
        const s = Math.sin(Math.PI * t); // 0 -> 1 -> 0
        const scaleFactorX = originalScale.x * (1 + (highlightScale - 1) * s);
        const scaleFactorY = originalScale.y * (1 + (highlightScale - 1) * s);
        const scaleFactorZ = originalScale.z * (1 + (highlightScale - 1) * s);
        obj.scale.set(scaleFactorX, scaleFactorY, scaleFactorZ);

        // 更新 overlay 的透明度与位置（overlay 已经是 world-space，需随 obj 的世界矩阵变化）
        for (const entry of highlightMeshes) {
            const { overlay, material } = entry;
            // 透明度随 s 变化（峰值为 highlightOpacityPeak）
            if (material) material.opacity = highlightOpacityPeak * s;
            // 保证 overlay 跟随目标对象的世界变换（重新应用父 mesh 的矩阵）
            if (entry.parent) {
                overlay.matrix.copy(entry.parent.matrixWorld);
            }
        }

        renderer.render(scene, camera);
        if (t < 1) {
            rafId = requestAnimationFrame(frame);
        } else {
            // 结束时规范化为 90 度步进并恢复视觉
            normalizeRotation(obj, axis);
            restoreVisuals();
            rotationAnimation = null;
        }
    }

    rafId = requestAnimationFrame(frame);
    return {
        cancel() {
            if (cancelled) return;
            cancelled = true;
            if (rafId) cancelAnimationFrame(rafId);
            try { restoreVisuals(); } catch (e) { console.warn('restoreVisuals error on cancel', e); }
            rotationAnimation = null;
        }
    };
}

function showRotationControls(mesh) {
    if (!mesh) return;
    
    const ui = createRotationControlsUI();
    rotationTarget = mesh;
    
    // 获取积木在屏幕上的位置
    const vector = new THREE.Vector3();
    vector.setFromMatrixPosition(mesh.matrixWorld);
    vector.project(camera);
    
    const widthHalf = window.innerWidth / 2;
    const heightHalf = window.innerHeight / 2;
    
    // 计算控件应该显示的位置（围绕积木中心）
    const x = (vector.x * widthHalf) + widthHalf;
    const y = -(vector.y * heightHalf) + heightHalf;
    
    // 设置控件位置，使其围绕积木
    ui.style.left = (x - 60) + 'px';
    ui.style.top = (y - 60) + 'px';
    ui.style.display = 'block';
}

function hideRotationControls() {
    if (rotationControlsContainer) rotationControlsContainer.style.display = 'none';
    rotationTarget = null;
}
