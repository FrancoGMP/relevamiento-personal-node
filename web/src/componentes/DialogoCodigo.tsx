// Muestra el código de activación. Solo se ve esta vez.
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import type { CodigoActivacion } from '../../../src/types/dominio';

interface Propiedades {
    nombre: string;
    activacion: CodigoActivacion;
    alCerrar: () => void;
}

export function DialogoCodigo({ nombre, activacion, alCerrar }: Propiedades) {
    // Sin onClose: así no se pierde el código por pulsar fuera
    return (
        <Dialog open fullWidth maxWidth="xs">
            <DialogTitle>Código para {nombre}</DialogTitle>
            <DialogContent>
                <Typography variant="h5" sx={{ fontFamily: 'monospace', textAlign: 'center', py: 2, userSelect: 'all' }}>
                    {activacion.codigo}
                </Typography>
                <Typography>
                    Entrégaselo en persona. En la pantalla de entrada debe elegir “Tengo un código de activación”.
                    Sirve una sola vez y vence el {new Date(activacion.vence).toLocaleString('es')}.
                </Typography>
                <Typography sx={{ mt: 1 }}>Cópialo ahora: no se puede volver a ver.</Typography>
                <Typography sx={{ mt: 1 }} variant="body2">
                    Si ya tenía una cuenta, su contraseña anterior sirve hasta que use este código. Para cortarle el
                    acceso ahora, dale de baja y reactívalo.
                </Typography>
            </DialogContent>
            <DialogActions>
                <Button variant="contained" onClick={alCerrar}>Ya lo copié</Button>
            </DialogActions>
        </Dialog>
    );
}
