// Configuración de conexión a Supabase
const SUPABASE_URL = 'https://hruenlfeqqmqwmhcfyff.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhydWVubGZlcXFtcXdtaGNmeWZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3Njc0NzksImV4cCI6MjExMjM0MzQ3OX0.KNQMsiLiDonuwHb-1tGPM1tjm1KowIZNWlGXct3wcO4';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let inventario = [];

// Referencias del DOM
const formProducto = document.getElementById('form-producto');
const tablaDespensa = document.getElementById('tabla-despensa');
const buscador = document.getElementById('buscador');
const filtroEstado = document.getElementById('filtro-estado');

// Calcular estado y días restantes de caducidad
function evaluarCaducidad(fechaStr) {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    const [anio, mes, dia] = fechaStr.split('-').map(Number);
    const fechaCad = new Date(anio, mes - 1, dia);

    const diffMs = fechaCad - hoy;
    const dias = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (dias < 0) {
        return {
            codigo: 'caducado',
            texto: `Caducado hace ${Math.abs(dias)} día(s)`,
            clase: 'badge-caducado'
        };
    } else if (dias <= 3) {
        const etiqueta = dias === 0 ? 'Caduca hoy' : `Caduca en ${dias} día(s)`;
        return {
            codigo: 'por-caducar',
            texto: etiqueta,
            clase: 'badge-por-caducar'
        };
    } else {
        return {
            codigo: 'vigente',
            texto: `Vigente (${dias} días)`,
            clase: 'badge-vigente'
        };
    }
}

// Actualizar tarjetas superiores (KPIs)
function actualizarKPIs() {
    let total = inventario.length;
    let porCaducar = 0;
    let caducados = 0;

    inventario.forEach(item => {
        const estado = evaluarCaducidad(item.fecha_caducidad).codigo;
        if (estado === 'por-caducar') porCaducar++;
        if (estado === 'caducado') caducados++;
    });

    document.getElementById('kpi-total').textContent = total;
    document.getElementById('kpi-por-caducar').textContent = porCaducar;
    document.getElementById('kpi-caducados').textContent = caducados;
}

// Renderizar tabla filtrada
function renderizarTabla() {
    const texto = buscador.value.toLowerCase().trim();
    const estadoFiltro = filtroEstado.value;

    const filtrados = inventario.filter(item => {
        const coincideTexto = item.producto.toLowerCase().includes(texto) ||
                              item.categoria.toLowerCase().includes(texto);
        const estadoItem = evaluarCaducidad(item.fecha_caducidad).codigo;
        const coincideEstado = estadoFiltro === 'todos' || estadoItem === estadoFiltro;
        return coincideTexto && coincideEstado;
    });

    if (filtrados.length === 0) {
        tablaDespensa.innerHTML = `
            <tr>
                <td colspan="6" class="texto-centro">No hay productos que coincidan con la búsqueda.</td>
            </tr>
        `;
        return;
    }

    tablaDespensa.innerHTML = filtrados.map(item => {
        const estado = evaluarCaducidad(item.fecha_caducidad);
        return `
            <tr>
                <td><strong>${item.producto}</strong></td>
                <td>${item.categoria}</td>
                <td>${item.cantidad} ${item.unidad}</td>
                <td>${item.fecha_caducidad}</td>
                <td><span class="badge ${estado.clase}">${estado.texto}</span></td>
                <td class="acciones">
                    <button class="btn-accion btn-consumir" onclick="consumirUno(${item.id}, ${item.cantidad})">-1 Usar</button>
                    <button class="btn-accion btn-eliminar" onclick="eliminarProducto(${item.id})">Eliminar</button>
                </td>
            </tr>
        `;
    }).join('');
}

// Leer datos desde Supabase
async function cargarDespensa() {
    const { data, error } = await db
        .from('despensa')
        .select('*')
        .order('fecha_caducidad', { ascending: true });

    if (error) {
        console.error('Error al cargar:', error);
        tablaDespensa.innerHTML = `
            <tr>
                <td colspan="6" class="texto-centro">Error al conectar con la base de datos: ${error.message}</td>
            </tr>
        `;
        return;
    }

    inventario = data || [];
    actualizarKPIs();
    renderizarTabla();
}

// Insertar nuevo producto
formProducto.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nuevoProducto = {
        producto: document.getElementById('producto').value.trim(),
        categoria: document.getElementById('categoria').value,
        cantidad: parseInt(document.getElementById('cantidad').value, 10),
        unidad: document.getElementById('unidad').value,
        fecha_caducidad: document.getElementById('fecha_caducidad').value
    };

    const { error } = await db.from('despensa').insert([nuevoProducto]);

    if (error) {
        alert('No se pudo guardar el producto: ' + error.message);
        return;
    }

    formProducto.reset();
    document.getElementById('cantidad').value = 1;
    await cargarDespensa();
});

// Restar 1 unidad o eliminar si llega a 0
async function consumirUno(id, cantidadActual) {
    if (cantidadActual <= 1) {
        await eliminarProducto(id);
        return;
    }

    const { error } = await db
        .from('despensa')
        .update({ cantidad: cantidadActual - 1 })
        .eq('id', id);

    if (error) {
        alert('Error al actualizar cantidad: ' + error.message);
        return;
    }

    await cargarDespensa();
}

// Eliminar producto
async function eliminarProducto(id) {
    const { error } = await db
        .from('despensa')
        .delete()
        .eq('id', id);

    if (error) {
        alert('Error al eliminar: ' + error.message);
        return;
    }

    await cargarDespensa();
}

// Eventos de filtros
buscador.addEventListener('input', renderizarTabla);
filtroEstado.addEventListener('change', renderizarTabla);

// Inicializar aplicación
cargarDespensa();