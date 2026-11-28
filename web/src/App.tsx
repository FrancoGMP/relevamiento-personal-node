// Barra de navegación y pantalla según la dirección (#/ o #/empleados)
import { useEffect, useSyncExternalStore } from 'react';
import AppBar from '@mui/material/AppBar';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { Asignar } from './paginas/Asignar';
import { Empleados } from './paginas/Empleados';

const PANTALLAS = [
    { ruta: '#/', titulo: 'Actividades' },
    { ruta: '#/empleados', titulo: 'Empleados' }
];

// Texto que solo leen los lectores de pantalla (el tamaño se fija donde se usa)
const SOLO_LECTORES = { position: 'absolute', overflow: 'hidden', clipPath: 'inset(50%)' } as const;

function suscribir(avisar: () => void) {
    window.addEventListener('hashchange', avisar);
    return () => window.removeEventListener('hashchange', avisar);
}

export function App() {
    const hash = useSyncExternalStore(suscribir, () => window.location.hash);
    const actual = hash === '#/empleados' ? '#/empleados' : '#/';
    const titulo = PANTALLAS.find(pantalla => pantalla.ruta === actual)!.titulo;

    useEffect(() => {
        document.title = `${titulo} - Turnos`;
    }, [titulo]);

    return (
        <>
            <AppBar position="static">
                <Toolbar component="nav" sx={{ gap: 1 }}>
                    <Typography variant="h6" component="span" sx={{ flexGrow: 1 }}>
                        Turnos
                    </Typography>
                    {PANTALLAS.map(({ ruta, titulo }) => (
                        <Button
                            key={ruta}
                            href={ruta}
                            color="inherit"
                            aria-current={ruta === actual ? 'page' : undefined}
                            sx={{ textDecoration: ruta === actual ? 'underline' : 'none' }}
                        >
                            {titulo}
                        </Button>
                    ))}
                </Toolbar>
            </AppBar>
            <Container component="main" sx={{ py: 3 }}>
                {/* width y height en px: en sx, el número 1 significa 100% */}
                <Typography component="h1" sx={{ ...SOLO_LECTORES, width: '1px', height: '1px' }}>{titulo}</Typography>
                {actual === '#/empleados' ? <Empleados /> : <Asignar />}
            </Container>
        </>
    );
}
