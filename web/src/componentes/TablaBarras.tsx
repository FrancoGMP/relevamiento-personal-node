// Gráfico de barras hecho tabla: las cifras van escritas y la barra solo las acompaña
import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { Theme } from '@mui/material/styles';
import type { ResumenEmpleado } from '../../../src/types/dominio';

export interface Serie {
    nombre: string;
    valor: (fila: ResumenEmpleado) => number;
}

interface Propiedades {
    titulo: string;
    series: Serie[];
    apiladas?: boolean; // true: partes de un total; false: una barra por serie
    formato?: (valor: number) => string;
    filas: ResumenEmpleado[];
    vacio: string;
}

// Cada serie se distingue por la trama además del color
const TRAMAS = [
    (tema: Theme) => ({ background: tema.palette.primary.main }),
    (tema: Theme) => ({
        background: `repeating-linear-gradient(45deg, ${tema.palette.warning.dark} 0 3px, transparent 3px 6px)`,
        border: `1px solid ${tema.palette.warning.dark}`
    }),
    (tema: Theme) => ({ border: `2px solid ${tema.palette.text.secondary}` }),
    (tema: Theme) => ({
        background: `repeating-linear-gradient(90deg, ${tema.palette.text.secondary} 0 2px, transparent 2px 5px)`,
        border: `1px solid ${tema.palette.text.secondary}`
    })
];

const SOLO_ANCHO = { display: { xs: 'none', sm: 'table-cell' }, width: '40%' };

function Tramo({ serie, ancho }: { serie: number; ancho: number }) {
    return <Box sx={[{ width: `${ancho}%`, height: 12, boxSizing: 'border-box' }, TRAMAS[serie]!]} />;
}

export function TablaBarras({ titulo, series, apiladas, formato = String, filas, vacio }: Propiedades) {
    const largo = (fila: ResumenEmpleado) => {
        const valores = series.map(serie => serie.valor(fila));
        return apiladas ? valores.reduce((a, b) => a + b, 0) : Math.max(...valores);
    };
    const maximo = Math.max(0, ...filas.map(largo));

    return (
        <Box component="section" sx={{ mb: 4 }}>
            <Typography variant="h5" component="h2" gutterBottom>{titulo}</Typography>
            {maximo === 0 ? <Typography>{vacio}</Typography> : (
                <TableContainer>
                    <Table size="small" aria-label={titulo}>
                        <TableHead>
                            <TableRow>
                                <TableCell>Empleado</TableCell>
                                <TableCell aria-hidden sx={SOLO_ANCHO} />
                                {series.map((serie, i) => (
                                    <TableCell key={serie.nombre} align="right">
                                        <Box aria-hidden sx={{ display: 'inline-block', width: 16, mr: 0.5 }}>
                                            <Tramo serie={i} ancho={100} />
                                        </Box>
                                        {serie.nombre}
                                    </TableCell>
                                ))}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filas.map(fila => (
                                <TableRow key={fila.id}>
                                    <TableCell component="th" scope="row">
                                        {fila.nombre} {fila.apellido}{!fila.activo && ' (de baja)'}
                                    </TableCell>
                                    <TableCell aria-hidden sx={SOLO_ANCHO}>
                                        <Box sx={{ display: 'flex', flexDirection: apiladas ? 'row' : 'column', gap: '2px' }}>
                                            {series.map((serie, i) => serie.valor(fila) > 0 && (
                                                <Tramo key={serie.nombre} serie={i}
                                                    ancho={serie.valor(fila) / maximo * 100} />
                                            ))}
                                        </Box>
                                    </TableCell>
                                    {series.map(serie => (
                                        <TableCell key={serie.nombre} align="right">
                                            {formato(serie.valor(fila))}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </Box>
    );
}
