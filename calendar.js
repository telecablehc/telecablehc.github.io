// Calendario de Telecable HC — OK Liga Iberdrola 2026/2027
// Generado a partir de la página guardada de la RFEP
// (https://www.hockeypatines.fep.es/?liga=3569&vista=calendar) el 16/11/2026.
// resultado: oficial de la RFEP, siempre "Telecable-rival". fecha vacía = sin fecha todavía.
// Para actualizarlo: guardar de nuevo la página de la RFEP en la carpeta y pedir que se regenere.
"use strict";

const COMPETICION = "OK Liga Iberdrola";
const TEMPORADA = "2026/2027";
// Página oficial (solo para consultarla: la RFEP no autoriza extraer sus datos de forma automática)
const RFEP_URL = "https://www.hockeypatines.fep.es/?liga=3569&vista=calendar";

const CALENDARIO = [
  {"id":"okli2627-j1","jornada":1,"fecha":"2026-10-31","hora":"19:15","local":true,"rival":"ORKLA BIGUES I RIELLS","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":"5-2"},
  {"id":"okli2627-j2","jornada":2,"fecha":"2026-11-07","hora":"17:30","local":false,"rival":"CATA CP VOLTREGA","pabellon":"PABELLÓ MUNICIPAL OLIVERAS DE LA RIVA","resultado":"2-1"},
  {"id":"okli2627-j3","jornada":3,"fecha":"2026-11-14","hora":"19:15","local":true,"rival":"CH MATARÓ","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":"6-0"},
  {"id":"okli2627-j4","jornada":4,"fecha":"2026-11-21","hora":"20:15","local":false,"rival":"UNIKAL HC RAXOI","pabellon":"PABELLON SANTIAGO VITE","resultado":""},
  {"id":"okli2627-j5","jornada":5,"fecha":"2026-11-25","hora":"21:00","local":false,"rival":"LLEIDANET HC ALPICAT","pabellon":"PAVELLO ANTONI ROURE","resultado":""},
  {"id":"okli2627-j6","jornada":6,"fecha":"2026-12-02","hora":"19:00","local":true,"rival":"FENIE ENERGIA CERDANYOLA CCH","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j7","jornada":7,"fecha":"2026-12-09","hora":"20:30","local":false,"rival":"BEMBIBRE HOCKEY CLUB","pabellon":"BEMBIBRE ARENA","resultado":""},
  {"id":"okli2627-j8","jornada":8,"fecha":"2026-12-13","hora":"12:30","local":true,"rival":"MARINEDA HOCKEY","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j9","jornada":9,"fecha":"2026-12-19","hora":"13:00","local":false,"rival":"ESNECA FRAGA","pabellon":"PAVELLON DEL SOTET","resultado":""},
  {"id":"okli2627-j10","jornada":10,"fecha":"2026-12-22","hora":"21:00","local":true,"rival":"CP VILA-SANA COOP D'IVARS","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j11","jornada":11,"fecha":"2027-01-09","hora":"19:45","local":false,"rival":"VICIO PHC SANT CUGAT","pabellon":"RAMBLA DEL CELLER PAV 2","resultado":""},
  {"id":"okli2627-j12","jornada":12,"fecha":"2027-01-20","hora":"21:00","local":true,"rival":"GENERALI HC PALAU","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j13","jornada":13,"fecha":"","hora":"","local":false,"rival":"MARTINELIA MANLLEU","pabellon":"PAVELLÓ MUNICIPAL DE MANLLEU","resultado":""},
  {"id":"okli2627-j14","jornada":14,"fecha":"2027-01-30","hora":"20:00","local":false,"rival":"ORKLA BIGUES I RIELLS","pabellon":"POLIESPORTIU MUNICIPAL BIGUES I RIELLS","resultado":""},
  {"id":"okli2627-j15","jornada":15,"fecha":"2027-02-06","hora":"19:15","local":true,"rival":"CATA CP VOLTREGA","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j16","jornada":16,"fecha":"2027-02-13","hora":"18:15","local":false,"rival":"CH MATARÓ","pabellon":"PAVELLO MUNICIPAL JAUME PARERA I LEÓN","resultado":""},
  {"id":"okli2627-j17","jornada":17,"fecha":"2027-02-20","hora":"19:15","local":true,"rival":"UNIKAL HC RAXOI","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j18","jornada":18,"fecha":"2027-03-06","hora":"19:15","local":true,"rival":"LLEIDANET HC ALPICAT","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j19","jornada":19,"fecha":"2027-03-13","hora":"17:00","local":false,"rival":"FENIE ENERGIA CERDANYOLA CCH","pabellon":"PAVELLÓ ESPORTIU CAN XARAU","resultado":""},
  {"id":"okli2627-j20","jornada":20,"fecha":"2027-03-20","hora":"19:15","local":true,"rival":"BEMBIBRE HOCKEY CLUB","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j21","jornada":21,"fecha":"2027-04-03","hora":"16:00","local":false,"rival":"MARINEDA HOCKEY","pabellon":"PALACIO DE LOS DEPORTES DE RIAZOR","resultado":""},
  {"id":"okli2627-j22","jornada":22,"fecha":"2027-04-17","hora":"19:15","local":true,"rival":"ESNECA FRAGA","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j23","jornada":23,"fecha":"2027-04-24","hora":"19:00","local":false,"rival":"CP VILA-SANA COOP D'IVARS","pabellon":"PAVELLÓ MUNICIPAL DE VILA-SANA","resultado":""},
  {"id":"okli2627-j24","jornada":24,"fecha":"2027-05-01","hora":"19:15","local":true,"rival":"VICIO PHC SANT CUGAT","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
  {"id":"okli2627-j25","jornada":25,"fecha":"","hora":"","local":false,"rival":"GENERALI HC PALAU","pabellon":"HOQUEI CLUB PALAU PLEGAMANS","resultado":""},
  {"id":"okli2627-j26","jornada":26,"fecha":"","hora":"","local":true,"rival":"MARTINELIA MANLLEU","pabellon":"PABELLÓN DE MATA JOVE (LA CALZADA)","resultado":""},
];
