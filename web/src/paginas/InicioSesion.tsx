// Pantalla de entrada
import { FormEvent, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi } from '../api';
import { Activacion } from './Activacion';
import type { SesionActual } from '../../../src/types/dominio';

export function InicioSesion({ alEntrar }: { alEntrar: (sesion: SesionActual) => void }) {
    const [usuario, setUsuario] = useState('');
    const [contrasena, setContrasena] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState('');
    const [activando, setActivando] = useState(false);
    const [aviso, setAviso] = useState('');

    async function entrar(evento: FormEvent) {
        evento.preventDefault();
        if (!usuario.trim() || !contrasena) {
            setError('Indica el usuario y la contraseña');
            return;
        }

        setEnviando(true);
        setError('');
        setAviso('');
        try {
            alEntrar(await api.iniciarSesion(usuario.trim(), contrasena));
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
                    <Button onClick={() => setActivando(true)}>Tengo un código de activación</Button>
                </Stack>
            </form>
        </Container>
    );
}
