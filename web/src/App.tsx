// Entrada, barra de navegación y pantalla según la dirección (#/, #/empleados o #/resumen)
import { useEffect, useState, useSyncExternalStore } from 'react';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi, SESION_TERMINADA } from './api';
import { Asignar } from './paginas/Asignar';
import { Empleados } from './paginas/Empleados';
import { InicioSesion } from './paginas/InicioSesion';
import { MiCuenta } from './paginas/MiCuenta';
import { Resumen } from './paginas/Resumen';
import type { SesionActual } from '../../src/types/dominio';

const PANTALLAS = [
    { ruta: '#/', titulo: 'Actividades' },
    { ruta: '#/empleados', titulo: 'Empleados' },
    { ruta: '#/resumen', titulo: 'Resumen' }
];

// Texto que solo leen los lectores de pantalla (el tamaño se fija donde se usa)
const SOLO_LECTORES = { position: 'absolute', overflow: 'hidden', clipPath: 'inset(50%)' } as const;

function suscribir(avisar: () => void) {
    window.addEventListener('hashchange', avisar);
    return () => window.removeEventListener('hashchange', avisar);
}

export function App() {
    const hash = useSyncExternalStore(suscribir, () => window.location.hash);
    // undefined = comprobando; null = sin entrar
    const [sesion, setSesion] = useState<SesionActual | null | undefined>(undefined);
    const [fallo, setFallo] = useState('');

    const actual = PANTALLAS.some(pantalla => pantalla.ruta === hash) ? hash : '#/';
    const esAdministrador = sesion?.rol === 'administrador';
    const titulo = !sesion ? 'Iniciar sesión'
        : esAdministrador ? PANTALLAS.find(pantalla => pantalla.ruta === actual)!.titulo
        : 'Mi cuenta';

    useEffect(() => {
        document.title = `${titulo} - Turnos`;
    }, [titulo]);

    useEffect(() => {
        const salir = () => setSesion(null);
        window.addEventListener(SESION_TERMINADA, salir);
        api.obtenerSesion()
            .then(setSesion)
            .catch(error => {
                setSesion(null);
                if (!(error instanceof ErrorDeApi && error.estado === 401)) {
                    console.error('Error al comprobar la sesión:', error);
                }
            });
        return () => window.removeEventListener(SESION_TERMINADA, salir);
    }, []);

    async function cerrarSesion() {
        setFallo('');
        try {
            await api.cerrarSesion();
            setSesion(null);
        } catch (error) {
            console.error('Error al cerrar la sesión:', error);
            setFallo('No se pudo cerrar la sesión. Inténtalo de nuevo.');
        }
    }

    if (sesion === undefined) return <CircularProgress aria-label="Cargando" sx={{ m: 4 }} />;
    if (sesion === null) return <InicioSesion alEntrar={setSesion} />;

    return (
        <>
            <AppBar position="static">
                <Toolbar component="nav" sx={{ gap: 1, flexWrap: 'wrap' }}>
                    <Typography variant="h6" component="span" sx={{ flexGrow: 1 }}>
                        Turnos
                    </Typography>
                    {esAdministrador && PANTALLAS.map(pantalla => (
                        <Button
                            key={pantalla.ruta}
                            href={pantalla.ruta}
                            color="inherit"
                            aria-current={pantalla.ruta === actual ? 'page' : undefined}
                            sx={{ textDecoration: pantalla.ruta === actual ? 'underline' : 'none' }}
                        >
                            {pantalla.titulo}
                        </Button>
                    ))}
                    <Button color="inherit" variant="outlined" onClick={cerrarSesion}>
                        Cerrar sesión ({sesion.usuario})
                    </Button>
                </Toolbar>
            </AppBar>
            <Container component="main" sx={{ py: 3 }}>
                {/* width y height en px: en sx, el número 1 significa 100% */}
                <Typography component="h1" sx={{ ...SOLO_LECTORES, width: '1px', height: '1px' }}>{titulo}</Typography>
                {fallo && <Alert severity="error" sx={{ mb: 2 }}>{fallo}</Alert>}
                {!esAdministrador
                    ? <MiCuenta />
                    : actual === '#/empleados' ? <Empleados />
                    : actual === '#/resumen' ? <Resumen /> : <Asignar />}
            </Container>
        </>
    );
}
