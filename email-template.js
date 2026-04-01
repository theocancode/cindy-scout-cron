const buildEmail = (jobs) => {
  const cityColors = {
    Vancouver: "#7BAD8A", Calgary: "#D4788A", Edmonton: "#8FA5B8",
    Kelowna: "#D4A435", Victoria: "#E07B6A", Regina: "#E09870",
    Saskatoon: "#9BB87A", Winnipeg: "#D4788A"
  };
  const getCityColor = (location) => {
    for (const [city, color] of Object.entries(cityColors)) {
      if (location && location.includes(city)) return color;
    }
    return "#9B8FBF";
  };

  const jobCards = jobs.map(job => {
    const color = getCityColor(job.location);
    const q = encodeURIComponent(`${job.title} ${job.company}`.trim());
    const loc = encodeURIComponent(job.location || "Canada");
    const linkedIn = `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${loc}`;
    const google = `https://www.google.com/search?q=${encodeURIComponent(`"${job.title}" "${job.company}" jobs Canada`)}`;
    const applyUrl = job.url && job.url !== "none" && job.url.startsWith("http") ? job.url : null;

    return `
      <div style="background:#ffffff;border-radius:12px;margin-bottom:16px;overflow:hidden;border:1px solid #EDD9D4;box-shadow:0 2px 8px rgba(180,100,100,0.08);">
        <div style="height:4px;background:${color};"></div>
        <div style="padding:16px 20px;">
          <div style="margin-bottom:8px;">
            <span style="display:inline-block;padding:3px 10px;border-radius:20px;background:${color}22;color:${color};font-size:11px;font-weight:700;letter-spacing:0.05em;">${job.location || "Canada"}</span>
            ${job.board ? `<span style="display:inline-block;margin-left:6px;padding:3px 10px;border-radius:20px;background:#FAF3EF;color:#A89090;font-size:11px;">${job.board}</span>` : ""}
            ${job.postedDays !== null ? `<span style="display:inline-block;margin-left:6px;color:#A89090;font-size:11px;">${job.postedDays}d ago</span>` : ""}
          </div>
          <div style="font-family:Georgia,serif;font-size:17px;font-weight:700;color:#3D2828;margin-bottom:4px;line-height:1.3;">${job.title || "Engineering Role"}</div>
          <div style="font-size:13px;color:#D4788A;font-weight:700;margin-bottom:8px;">${job.company || "Company not listed"}</div>
          ${job.description ? `<div style="font-size:13px;color:#7A6060;line-height:1.5;margin-bottom:12px;">${job.description}</div>` : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${applyUrl
              ? `<a href="${applyUrl}" style="display:inline-block;padding:8px 18px;border-radius:20px;background:${color};color:#ffffff;font-size:12px;font-weight:700;text-decoration:none;">Apply Directly</a>`
              : `<a href="${linkedIn}" style="display:inline-block;padding:8px 18px;border-radius:20px;background:${color};color:#ffffff;font-size:12px;font-weight:700;text-decoration:none;">Search LinkedIn</a>`
            }
            <a href="${google}" style="display:inline-block;padding:8px 16px;border-radius:20px;background:#FAF3EF;color:#7A6060;font-size:12px;font-weight:600;text-decoration:none;border:1px solid #EDD9D4;">Google</a>
          </div>
        </div>
      </div>`;
  }).join("");

  const cityBreakdown = {};
  jobs.forEach(j => {
    const city = j.location ? j.location.split(",")[0].trim() : "Other";
    cityBreakdown[city] = (cityBreakdown[city] || 0) + 1;
  });
  const cityTags = Object.entries(cityBreakdown).map(([city, count]) => {
    const color = getCityColor(city);
    return `<span style="display:inline-block;padding:4px 12px;border-radius:20px;background:${color}22;color:${color};font-size:12px;font-weight:700;margin:3px;">${city}: ${count}</span>`;
  }).join("");

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#FDF7F4;font-family:'Nunito','Helvetica Neue',Helvetica,Arial,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px;">

    <!-- Header -->
    <div style="background:linear-gradient(135deg,#D4788A,#9B8FBF);border-radius:16px;padding:28px 28px 24px;margin-bottom:20px;text-align:center;">
      <div style="font-size:40px;margin-bottom:8px;">🤖🐱</div>
      <div style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#ffffff;margin-bottom:6px;">Theodore found ${jobs.length} new role${jobs.length !== 1 ? "s" : ""}!</div>
      <div style="font-size:14px;color:rgba(255,255,255,0.85);font-weight:500;">Meow! Your scouting report is ready, Cindy.</div>
    </div>

    <!-- City summary -->
    <div style="background:#ffffff;border-radius:12px;padding:16px 20px;margin-bottom:20px;border:1px solid #EDD9D4;text-align:center;">
      <div style="font-size:11px;font-weight:800;color:#D4788A;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:10px;">Roles by City</div>
      ${cityTags}
    </div>

    <!-- Job cards -->
    <div style="font-size:11px;font-weight:800;color:#D4788A;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:12px;padding-left:4px;">New Roles</div>
    ${jobCards}

    <!-- Footer -->
    <div style="text-align:center;padding:20px;margin-top:8px;">
      <a href="https://scout.cdmine.me" style="display:inline-block;padding:12px 28px;border-radius:25px;background:#D4788A;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;box-shadow:0 2px 10px rgba(212,120,138,0.4);">Open Job Scout</a>
      <div style="margin-top:16px;font-size:12px;color:#A89090;line-height:1.6;">
        Theodore checks for new roles every 3 days.<br/>
        <a href="https://scout.cdmine.me" style="color:#D4788A;text-decoration:none;">scout.cdmine.me</a>
      </div>
      <div style="margin-top:12px;font-size:11px;color:#C8B0B0;">
        — Theodore, Golden Scottish Fold & AI Robot Cat 🐾
      </div>
    </div>
  </div>
</body>
</html>`;
};

module.exports = { buildEmail };
