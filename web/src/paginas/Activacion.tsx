// El empleado crea su cuenta con el código que le entregó el administrador
import { FormEvent, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi } from '../api';

interface Propiedades {
    alTerminar: (mensaje?: string) => void;
}

export function Activacion({ alTerminar }: Propiedades) {
    const [codigo, setCodigo] = useState('');
    const [usuario, setUsuario] = useState('');
    const [contrasena, setContrasena] = useState('');
    const [repetida, setRepetida] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState('');

    async function activar(evento: FormEvent) {
        evento.preventDefault();
        if (!codigo.trim() || !usuario.trim() || !contrasena) {
            setError('Completa todos los campos');
            return;
        }
        if (contrasena !== repetida) {
            setError('Las contraseñas no coinciden');
            return;
        }

        setEnviando(true);
        setError('');
        try {
            const { mensaje } = await api.activar(codigo.trim(), usuario.trim(), contrasena);
            alTerminar(mensaje);
        } catch (fallo) {
            const explicacion = fallo instanceof ErrorDeApi ? fallo.mensaje : undefined;
            setError(explicacion || 'No se pudo activar la cuenta. Inténtalo de nuevo.');
            setEnviando(false);
        }
    }

    return (
        <Container component="main" maxWidth="xs" sx={{ py: 6 }}>
            <form onSubmit={activar} noValidate>
                <Stack spacing={2}>
                    <Typography variant="h4" component="h1">Activar cuenta</Typography>
                    <TextField label="Código de activación" autoFocus required autoComplete="off"
                        value={codigo} onChange={evento => setCodigo(evento.target.value)} />
                    <TextField label="Elige un usuario" required autoComplete="username"
                        helperText="Sin espacios ni tildes"
                        value={usuario} onChange={evento => setUsuario(evento.target.value)} />
                    <TextField label="Elige una contraseña" type="password" required autoComplete="new-password"
                        helperText="12 caracteres como mínimo"
                        value={contrasena} onChange={evento => setContrasena(evento.target.value)} />
                    <TextField label="Repite la contraseña" type="password" required autoComplete="new-password"
                        value={repetida} onChange={evento => setRepetida(evento.target.value)} />
                    {error && <Alert severity="error">{error}</Alert>}
                    <Button type="submit" variant="contained" disabled={enviando}>
                        {enviando ? 'Activando…' : 'Activar cuenta'}
                    </Button>
                    <Button onClick={() => alTerminar()}>Volver</Button>
                </Stack>
            </form>
        </Container>
    );
}
