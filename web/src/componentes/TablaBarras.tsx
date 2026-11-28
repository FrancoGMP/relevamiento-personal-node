// Gráfico de barras con las cifras escritas: tabla en pantallas anchas, un bloque por empleado en las estrechas
import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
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
    nota?: string; // Cómo se cuenta, debajo del título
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

// El apellido va primero porque así se ordenan los empleados
export const nombreOrdenado = ({ apellido, nombre, activo }: { apellido: string; nombre: string; activo: boolean }) =>
    `${apellido}, ${nombre}${activo ? '' : ' (de baja)'}`;

export function Tramo({ serie, ancho }: { serie: number; ancho: number }) {
    return <Box sx={[{ width: `${ancho}%`, height: 12, boxSizing: 'border-box' }, TRAMAS[serie]!]} />;
}

export function Muestra({ serie }: { serie: number }) {
    return (
        <Box aria-hidden component="span" sx={{ display: 'inline-block', width: 16, mr: 0.5 }}>
            <Tramo serie={serie} ancho={100} />
        </Box>
    );
}

export function TablaBarras({ titulo, series, apiladas, formato = String, filas, vacio, nota }: Propiedades) {
    const largo = (fila: ResumenEmpleado) => {
        const valores = series.map(serie => serie.valor(fila));
        return apiladas ? valores.reduce((a, b) => a + b, 0) : Math.max(...valores);
    };
    const maximo = Math.max(0, ...filas.map(largo));
    const estrecha = useMediaQuery((tema: Theme) => tema.breakpoints.down('md'), { noSsr: true });

    const barra = (fila: ResumenEmpleado) => (
        <Box aria-hidden sx={{ display: 'flex', flexDirection: apiladas ? 'row' : 'column', gap: '2px' }}>
            {series.map((serie, i) => serie.valor(fila) > 0 && (
                <Tramo key={serie.nombre} serie={i} ancho={serie.valor(fila) / maximo * 100} />
            ))}
        </Box>
    );

    return (
        <Box component="section" sx={{ mb: 4 }}>
            <Typography variant="h5" component="h2" gutterBottom>{titulo}</Typography>
            {nota && <Typography variant="body2" sx={{ mb: 1 }}>{nota}</Typography>}
            {maximo === 0 ? <Typography>{vacio}</Typography> : estrecha ? (
                <Box component="ul" aria-label={titulo} sx={{ listStyle: 'none', p: 0, m: 0 }}>
                    {filas.map(fila => (
                        <Box component="li" key={fila.id} sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
                            <Typography component="h3" sx={{ fontWeight: 'bold', mb: 0.5, overflowWrap: 'anywhere' }}>
                                {nombreOrdenado(fila)}
                            </Typography>
                            {barra(fila)}
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, mt: 0.5 }}>
                                {series.map((serie, i) => (
                                    <Typography key={serie.nombre} variant="body2">
                                        <Muestra serie={i} />
                                        {serie.nombre}: {formato(serie.valor(fila))}
                                    </Typography>
                                ))}
                            </Box>
                        </Box>
                    ))}
                </Box>
            ) : (
                <TableContainer>
                    {/* Columnas fijas para que las barras empiecen igual en todas las tablas */}
                    <Table size="small" aria-label={titulo} sx={{ tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ width: '25%' }}>Empleado</TableCell>
                                <TableCell aria-hidden sx={{ width: '35%' }} />
                                {series.map((serie, i) => (
                                    <TableCell key={serie.nombre} align="right" sx={{ px: 1 }}>
                                        <Muestra serie={i} />
                                        {serie.nombre}
                                    </TableCell>
                                ))}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filas.map(fila => (
                                <TableRow key={fila.id}>
                                    <TableCell component="th" scope="row" sx={{ overflowWrap: 'anywhere' }}>
                                        {nombreOrdenado(fila)}
                                    </TableCell>
                                    <TableCell aria-hidden>{barra(fila)}</TableCell>
                                    {series.map(serie => (
                                        <TableCell key={serie.nombre} align="right" sx={{ px: 1 }}>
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
