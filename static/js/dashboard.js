let statusChart = null;
let salesChart = null;

function loadDashboard(start=null, end=null){

  let url = "/dashboard/api/stats/";

  if(start || end){
    url += `?start=${start || ""}&end=${end || ""}`;
  }

  fetch(url)
  .then(res => res.json())
  .then(data => {

    document.getElementById("totalSales").innerText =
      data.total_sales ? data.total_sales + " FCFA" : "0 FCFA";

    document.getElementById("totalOrders").innerText =
      data.total_orders || 0;

    // Graphiques
    const statusLabels = data.by_status.map(s => s.status);
    const statusData = data.by_status.map(s => s.count);

    if(statusChart) statusChart.destroy();
    if(salesChart) salesChart.destroy();

    if(statusData.length > 0){
      statusChart = new Chart(document.getElementById("statusChart"), {
        type: "doughnut",
        data: {
          labels: statusLabels,
          datasets: [{
            data: statusData
          }]
        }
      });
    }

    const days = data.last7days.map(d => d.day);
    const totals = data.last7days.map(d => d.total);

    if(days.length > 0){
      salesChart = new Chart(document.getElementById("salesChart"), {
        type: "line",
        data: {
          labels: days,
          datasets: [{
            data: totals,
            fill: false,
            tension: 0.3
          }]
        }
      });
    }

  });
}

// Bouton filtre
document.getElementById("filterBtn").addEventListener("click", () => {
  const start = document.getElementById("startDate").value;
  const end = document.getElementById("endDate").value;
  loadDashboard(start, end);
});

// Chargement initial
loadDashboard();
