// Pantalla de entrada
import { FormEvent, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi } from '../api';
import { Activacion } from './Activacion';
import type { AccesoDemo, SesionActual } from '../../../src/types/dominio';

export function InicioSesion({ alEntrar }: { alEntrar: (sesion: SesionActual) => void }) {
    const [usuario, setUsuario] = useState('');
    const [contrasena, setContrasena] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState('');
    const [activando, setActivando] = useState(false);
    const [aviso, setAviso] = useState('');
    const [accesosDemo, setAccesosDemo] = useState<AccesoDemo[]>([]);

    // Fuera de la demostración la ruta no existe y la pantalla queda como siempre
    useEffect(() => {
        api.obtenerAccesosDemo()
            .then(accesos => setAccesosDemo(Array.isArray(accesos) ? accesos : []))
            .catch(() => setAccesosDemo([]));
    }, []);

    function entrar(evento: FormEvent) {
        evento.preventDefault();
        if (!usuario.trim() || !contrasena) {
            setError('Indica el usuario y la contraseña');
            return;
        }
        iniciar(usuario.trim(), contrasena);
    }

    async function iniciar(nombre: string, clave: string) {
        setEnviando(true);
        setError('');
        setAviso('');
        try {
            alEntrar(await api.iniciarSesion(nombre, clave));
        } catch (fallo) {
            const explicacion = fallo instanceof ErrorDeApi ? fallo.mensaje : undefined;
            setError(explicacion || 'No se pudo iniciar sesión. Inténtalo de nuevo.');
            setContrasena('');
            setEnviando(false);
        }
    }

    if (activando) {
        return (
            <Activacion
                alTerminar={mensaje => {
                    setAviso(mensaje ?? '');
                    setError('');
                    setActivando(false);
                }}
            />
        );
    }

    return (
        <Container component="main" maxWidth="xs" sx={{ py: 8 }}>
            <form onSubmit={entrar} noValidate>
                <Stack spacing={2}>
                    <Typography variant="h4" component="h1">Iniciar sesión</Typography>
                    <TextField
                        label="Usuario"
                        autoComplete="username"
                        autoFocus
                        required
                        value={usuario}
                        onChange={evento => setUsuario(evento.target.value)}
                    />
                    <TextField
                        label="Contraseña"
                        type="password"
                        autoComplete="current-password"
                        required
                        value={contrasena}
                        onChange={evento => setContrasena(evento.target.value)}
                    />
                    {aviso && <Alert severity="success">{aviso}</Alert>}
                    {error && <Alert severity="error">{error}</Alert>}
                    <Button type="submit" variant="contained" disabled={enviando}>
                        {enviando ? 'Entrando…' : 'Entrar'}
                    </Button>
                    {accesosDemo.length === 0 ? (
                        <Button onClick={() => setActivando(true)}>Tengo un código de activación</Button>
                    ) : (
                        <>
                            <Alert severity="info">
                                Demostración pública: no escribas datos reales. Se restablece una vez al día.
                            </Alert>
                            {accesosDemo.map(acceso => (
                                <Button
                                    key={acceso.usuario}
                                    variant="outlined"
                                    disabled={enviando}
                                    onClick={() => iniciar(acceso.usuario, acceso.contrasena)}
                                >
                                    Entrar como {acceso.rol}
                                </Button>
                            ))}
                        </>
                    )}
                </Stack>
            </form>
        </Container>
    );
}
