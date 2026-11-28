// Pantalla "Actividades": asignar actividad y turno
// Cargar los empleados reales, para asignar usando sus IDs de la base
function cargarEmpleados() {
    const lista = document.getElementById('lista-empleados');

    api.obtenerEmpleados()
        .then(empleados => {
            empleados.forEach(empleado => {
                const item = document.createElement('li');
                item.className = 'collection-item';

                const nombre = document.createElement('span');
                nombre.textContent = `${empleado.nombre} ${empleado.apellido}`;

                const label = document.createElement('label');
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.className = 'asignar';
                checkbox.dataset.id = empleado.id;
                const texto = document.createElement('span');
                texto.textContent = 'Asignar';

                label.append(checkbox, texto);
                item.append(nombre, label);
                lista.appendChild(item);
            });
        })
        .catch(error => {
            console.error('Error al cargar empleados:', error);
            alert('No se pudo cargar la lista de empleados.');
        });
}

cargarEmpleados();

// Guardar actividades y turnos
document.getElementById('guardar').addEventListener('click', function() {
    const boton = this;
    const checkboxes = document.querySelectorAll('.asignar:checked');
    const descripcion = document.getElementById('tarea').value;

    // Obtener la fecha, horario de inicio y fin del turno
    const fechaTurno = document.getElementById('fechaTurno').value;
    const horarioInicio = document.getElementById('horarioInicio').value;
    const horarioFin = document.getElementById('horarioFin').value;

    if (checkboxes.length === 0 || !descripcion || !fechaTurno || !horarioInicio || !horarioFin) {
        alert('Por favor, completa todos los campos antes de guardar.');
        return;
    }

    // Asignar actividad y turno a cada empleado seleccionado.
    // El array se crea en cada envío: si uno falla, no se acumula en el siguiente.
    const actividadesAsignadas = Array.from(checkboxes, checkbox => ({
        empleado_id: checkbox.getAttribute('data-id'),
        descripcion,
        fecha: new Date().toLocaleDateString('en-CA'), // Fecha local en formato 'YYYY-MM-DD'
        turno: {
            fecha: fechaTurno,
            horario_inicio: horarioInicio,
            horario_fin: horarioFin
        }
    }));

    boton.disabled = true; // Evitar envíos repetidos

    // Enviar las actividades asignadas al servidor
    api.guardarAsignaciones(actividadesAsignadas)
    .then(data => {
        alert(data.mensaje);
        document.getElementById('tarea').value = ''; // Limpiar el campo de actividad
        document.getElementById('fechaTurno').value = ''; // Limpiar fecha del turno
        document.getElementById('horarioInicio').value = ''; // Limpiar horario de inicio
        document.getElementById('horarioFin').value = ''; // Limpiar horario de fin

        // Desmarcar todos los checkboxes
        checkboxes.forEach(checkbox => {
            checkbox.checked = false;
        });
    })
    .catch(error => {
        console.error('Error:', error);
        alert(error.mensaje || 'Hubo un error al guardar las actividades y los turnos. Inténtalo de nuevo más tarde.');
    })
    .finally(() => {
        boton.disabled = false;
    });
});
