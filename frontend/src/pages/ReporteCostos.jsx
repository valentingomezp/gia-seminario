import { PageHeader } from '../components/ui';
import ReporteCostosOt from '../components/ReporteCostosOt';

// SCRUM-26: reporte de costos y margen de las OT finalizadas, como sección propia del menú.
// "Ver OT" abre el detalle en Órdenes de trabajo.
function ReporteCostos({ onVerOrden }) {
  return (
    <div className="pagina">
      <div className="print:hidden">
        <PageHeader
          titulo="Reporte de costos"
          descripcion="Cobrado, costo de repuestos y margen de las órdenes de trabajo finalizadas."
        />
      </div>
      <ReporteCostosOt onVer={onVerOrden} />
    </div>
  );
}

export default ReporteCostos;
