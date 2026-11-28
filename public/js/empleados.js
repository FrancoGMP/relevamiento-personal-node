// Pantalla "Empleados": tarjetas y reporte
// Inicialización del modal
document.addEventListener('DOMContentLoaded', function() {
    var elems = document.querySelectorAll('.modal');
    M.Modal.init(elems);
});

// Función para abrir el modal y cargar las actividades del empleado
function abrirReporte(empleadoId) {
    api.obtenerReporte(empleadoId)
        .then(data => {
            const listaActividades = document.getElementById('lista-actividades');
            listaActividades.innerHTML = ''; // Limpiar lista

            if (data.length === 0) {
                listaActividades.innerHTML = '<li>No hay actividades registradas para este empleado.</li>';
            } else {
                data.forEach(item => {
                    const li = document.createElement('li');
                    const turno = item.fecha_turno
                        ? `Turno: ${item.fecha_turno}, Inicio: ${item.horario_inicio}, Fin: ${item.horario_fin}`
                        : 'Sin turno asignado';
                    li.textContent = `Actividad: ${item.descripcion}, Registrada: ${item.fecha}, ${turno}`;
                    listaActividades.appendChild(li);
                });
            }

            const modalInstance = M.Modal.getInstance(document.getElementById('modal-reporte'));
            modalInstance.open();
        })
        .catch(error => {
            console.error('Error al obtener el reporte:', error);
            alert('Error al obtener el reporte del empleado.');
        });
}

// Función para cargar los empleados
function cargarEmpleados() {
    api.obtenerEmpleados()
        .then(empleados => {
            const empleadosContainer = document.getElementById('empleados-container');
            empleados.forEach(empleado => {
                const card = document.createElement('div');
                card.classList.add('col', 's12', 'm6', 'l4');
                card.innerHTML = `
                    <div class="card">
                        <div class="card-content">
                            <span class="card-title">${empleado.nombre} ${empleado.apellido}</span>
                            <p>Puesto: ${empleado.puesto}</p>
                        </div>
                        <div class="card-action">
                            <a href="#modal-reporte" class="btn modal-trigger btn-generar-reporte" data-id="${empleado.id}">Generar reporte</a>
                        </div>
                    </div>
                `;
                empleadosContainer.appendChild(card);
            });

            // Agregar eventos a los botones de "Generar reporte"
            document.querySelectorAll('.btn-generar-reporte').forEach(button => {
                button.addEventListener('click', function() {
                    const empleadoId = this.getAttribute('data-id');
                    abrirReporte(empleadoId);
                });
            });
        })
        .catch(error => console.error('Error al cargar empleados:', error));
}

// Cargar empleados al cargar la página
document.addEventListener('DOMContentLoaded', cargarEmpleados);
