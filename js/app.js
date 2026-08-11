const estado = {
  photo: null,
  focal: { zoom: 1, focalX: 0.5, focalY: 0.5 },
  credito: '',
  titulo: '',
  color: 'azul',
  vista: 'portada',
};

const previewCanvas = document.getElementById('canvas-preview');
const previewWrap = document.getElementById('preview-wrap');
const exportCanvas = document.getElementById('canvas-export');
const elEstado = document.getElementById('estado');
const selColor = document.getElementById('input-color');

function setEstado(msg) { elEstado.textContent = msg || ''; }

Object.keys(PALETTE).forEach((k) => {
  const o = document.createElement('option');
  o.value = k; o.textContent = PALETTE[k].label;
  selColor.appendChild(o);
});
selColor.value = 'azul';

async function actualizarPreview() {
  if (estado.vista === 'portada') {
    await dibujarPortada(previewCanvas, { photo: estado.photo, focal: estado.focal, credito: estado.credito });
  } else {
    await dibujarMiniatura(previewCanvas, {
      photo: estado.photo, focal: estado.focal, titulo: estado.titulo, color: estado.color,
    });
  }
}

document.getElementById('input-foto').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = async () => {
    estado.photo = img;
    estado.focal = { zoom: 1, focalX: 0.5, focalY: 0.5 };
    document.getElementById('input-zoom').value = 1;
    await actualizarPreview();
  };
  img.src = url;
});

document.getElementById('input-zoom').addEventListener('input', async (e) => {
  estado.focal.zoom = parseFloat(e.target.value);
  await actualizarPreview();
});

document.getElementById('input-credito').addEventListener('input', async (e) => {
  estado.credito = e.target.value;
  await actualizarPreview();
});

document.getElementById('input-titulo').addEventListener('input', async (e) => {
  estado.titulo = e.target.value;
  await actualizarPreview();
});

selColor.addEventListener('change', async (e) => {
  estado.color = e.target.value;
  if (estado.vista === 'miniatura') await actualizarPreview();
});

document.querySelectorAll('input[name="vista"]').forEach((r) => {
  r.addEventListener('change', async (e) => {
    estado.vista = e.target.value;
    await actualizarPreview();
  });
});

// Arrastrar la foto en la vista previa para reencuadrar (mueve el foco normalizado).
let arrastrando = false;
let inicio = { x: 0, y: 0, focalX: 0.5, focalY: 0.5 };

previewWrap.addEventListener('mousedown', (e) => {
  if (!estado.photo) return;
  arrastrando = true;
  previewWrap.classList.add('arrastrando');
  inicio = { x: e.clientX, y: e.clientY, focalX: estado.focal.focalX, focalY: estado.focal.focalY };
});

window.addEventListener('mousemove', async (e) => {
  if (!arrastrando) return;
  const rect = previewWrap.getBoundingClientRect();
  const dx = (e.clientX - inicio.x) / rect.width;
  const dy = (e.clientY - inicio.y) / rect.height;
  estado.focal.focalX = Math.max(0, Math.min(1, inicio.focalX - dx));
  estado.focal.focalY = Math.max(0, Math.min(1, inicio.focalY - dy));
  await actualizarPreview();
});

window.addEventListener('mouseup', () => {
  arrastrando = false;
  previewWrap.classList.remove('arrastrando');
});

document.getElementById('btn-portada').addEventListener('click', async () => {
  setEstado('Generando portada…');
  await dibujarPortada(exportCanvas, { photo: estado.photo, focal: estado.focal, credito: estado.credito });
  const blob = await exportarWebp(exportCanvas, 100 * 1024);
  descargarBlob(blob, 'portada-cedetrabajo.webp');
  setEstado(`Portada lista (${Math.round(blob.size / 1024)} KB).`);
});

document.getElementById('btn-miniatura').addEventListener('click', async () => {
  setEstado('Generando miniatura…');
  await dibujarMiniatura(exportCanvas, {
    photo: estado.photo, focal: estado.focal, titulo: estado.titulo, color: estado.color,
  });
  const blob = await exportarWebp(exportCanvas, 100 * 1024);
  descargarBlob(blob, `miniatura-cedetrabajo-${estado.color}.webp`);
  setEstado(`Miniatura lista (${Math.round(blob.size / 1024)} KB).`);
});

// Primer render (sin foto) para mostrar el layout de una vez.
actualizarPreview();
