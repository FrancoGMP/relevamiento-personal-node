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
                // textContent muestra los datos como texto, aunque contengan HTML
                const crear = (etiqueta, clase, texto) => {
                    const elemento = document.createElement(etiqueta);
                    elemento.className = clase;
                    if (texto) elemento.textContent = texto;
                    return elemento;
                };

                const boton = crear('a', 'btn modal-trigger btn-generar-reporte', 'Generar reporte');
                boton.href = '#modal-reporte';
                boton.dataset.id = empleado.id;

                const contenido = crear('div', 'card-content');
                contenido.append(
                    crear('span', 'card-title', `${empleado.nombre} ${empleado.apellido}`),
                    crear('p', '', `Puesto: ${empleado.puesto}`)
                );
                const acciones = crear('div', 'card-action');
                acciones.append(boton);
                const tarjeta = crear('div', 'card');
                tarjeta.append(contenido, acciones);

                const card = crear('div', 'col s12 m6 l4');
                card.append(tarjeta);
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
