for (const role of ["CANDIDATE", "SCANNER", "ADMIN"])
  console.log(role, process.env["PORTAL_" + role]);
console.log("Private local demo keys. Do not paste or record these.");
