const signupForm = document.getElementById("signupForm");
const sendOtpBtn = document.getElementById("sendOtpBtn");
const otpSection = document.getElementById("otpSection");
const signupMessage = document.getElementById("signupMessage");

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");

let resendTimer = null;
let resendSeconds = 60;

// ================= PAGE PROTECTION =================
document.addEventListener("DOMContentLoaded", async () => {
  const isLoginPage = !!document.getElementById("loginForm");
  const isSignupPage = !!document.getElementById("signupForm");

  if (isLoginPage || isSignupPage) {
    const { data, error } = await supabaseClient.auth.getSession();

    if (!error && data.session) {
      window.location.href = "dashboard.html";
      return;
    }
  }
});

function startResendCountdown() {
  if (resendTimer) clearInterval(resendTimer);

  resendSeconds = 60;
  sendOtpBtn.disabled = true;
  sendOtpBtn.textContent = `Resend in ${resendSeconds}s`;

  resendTimer = setInterval(() => {
    resendSeconds--;
    sendOtpBtn.textContent = `Resend in ${resendSeconds}s`;

    if (resendSeconds <= 0) {
      clearInterval(resendTimer);
      resendTimer = null;
      sendOtpBtn.disabled = false;
      sendOtpBtn.textContent = "Resend Code";
    }
  }, 1000);
}

// ================= SEND OTP / SIGNUP =================
if (sendOtpBtn) {
  sendOtpBtn.addEventListener("click", async () => {
    const name = document.getElementById("signupName").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value.trim();

    signupMessage.textContent = "";
    signupMessage.style.color = "red";

    if (!name || !email || !password) {
      signupMessage.textContent = "Please fill all fields first.";
      return;
    }

    if (password.length < 6) {
      signupMessage.textContent = "Password must be at least 6 characters.";
      return;
    }

    sendOtpBtn.disabled = true;
    sendOtpBtn.textContent = "Sending...";

    const { data, error } = await supabaseClient.auth.signUp({
      email: email,
      password: password,
      options: {
        data: {
          full_name: name,
          role: "admin"
        }
      }
    });

    console.log("Signup response:", data);
    console.log("Signup error:", error);

    if (error) {
      const msg = error.message.toLowerCase();

      if (msg.includes("rate limit") || msg.includes("too many requests")) {
        signupMessage.textContent =
          "Too many requests. Wait a little longer, then try again.";
        signupMessage.style.color = "red";
        startResendCountdown();
        return;
      }

      signupMessage.textContent = error.message;
      signupMessage.style.color = "red";
      sendOtpBtn.disabled = false;
      sendOtpBtn.textContent = "Send Verification Code";
      return;
    }

    localStorage.setItem("pendingName", name);
    localStorage.setItem("pendingEmail", email);

    otpSection.style.display = "block";
    signupMessage.textContent =
      "Verification code sent successfully. Check Inbox, Spam, and Promotions.";
    signupMessage.style.color = "green";

    startResendCountdown();
  });
}

// ================= VERIFY OTP =================
if (signupForm) {
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name =
      localStorage.getItem("pendingName") ||
      document.getElementById("signupName").value.trim();

    const email =
      localStorage.getItem("pendingEmail") ||
      document.getElementById("signupEmail").value.trim();

    const otp = document.getElementById("signupOtp").value.trim();
    const verifyOtpBtn = document.getElementById("verifyOtpBtn");

    if (!otp) {
      signupMessage.textContent = "Please enter the verification code.";
      signupMessage.style.color = "red";
      return;
    }

    if (otp.length !== 8) {
      signupMessage.textContent = "Please enter the full 8-digit verification code.";
      signupMessage.style.color = "red";
      return;
    }

    verifyOtpBtn.disabled = true;
    verifyOtpBtn.textContent = "Verifying...";

    const { data, error } = await supabaseClient.auth.verifyOtp({
      email: email,
      token: otp,
      type: "email"
    });

    console.log("Verify response:", data);
    console.log("Verify error:", error);

    if (error) {
      signupMessage.textContent = "Invalid or expired OTP.";
      signupMessage.style.color = "red";
      verifyOtpBtn.disabled = false;
      verifyOtpBtn.textContent = "Verify Code";
      return;
    }

    const authUserId = data?.user?.id;

    if (!authUserId) {
      signupMessage.textContent = "User verified but user ID not found.";
      signupMessage.style.color = "red";
      verifyOtpBtn.disabled = false;
      verifyOtpBtn.textContent = "Verify Code";
      return;
    }

    const { error: insertError } = await supabaseClient
      .from("users")
      .upsert(
        [
          {
            auth_id: authUserId,
            name: name,
            email: email,
            role: "admin"
          }
        ],
        { onConflict: "auth_id" }
      );

    if (insertError) {
      console.error("Insert error full:", insertError);
      signupMessage.textContent = insertError.message;
      signupMessage.style.color = "red";
      verifyOtpBtn.disabled = false;
      verifyOtpBtn.textContent = "Verify Code";
      return;
    }

    localStorage.setItem(
      "currentUser",
      JSON.stringify({
        auth_id: authUserId,
        name,
        email,
        role: "admin"
      })
    );

    localStorage.removeItem("pendingName");
    localStorage.removeItem("pendingEmail");

    signupMessage.textContent = "Email verified and profile saved successfully!";
    signupMessage.style.color = "green";

    verifyOtpBtn.disabled = false;
    verifyOtpBtn.textContent = "Verify Code";

    window.location.href = "dashboard.html";
  });
}

// ================= LOGIN =================
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value.trim();

    loginMessage.textContent = "";
    loginMessage.style.color = "red";

    if (!email || !password) {
      loginMessage.textContent = "Please enter email and password.";
      return;
    }

    loginMessage.textContent = "Logging in...";
    loginMessage.style.color = "black";

    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

    console.log("Login response:", data);
    console.log("Login error:", error);

    if (error) {
      loginMessage.textContent = error.message;
      loginMessage.style.color = "red";
      return;
    }

    const authUserId = data?.user?.id;

    if (!authUserId) {
      loginMessage.textContent = "Login succeeded but user not found.";
      loginMessage.style.color = "red";
      return;
    }

    const { data: userData, error: userError } = await supabaseClient
      .from("users")
      .select("*")
      .eq("auth_id", authUserId)
      .single();

    if (userError) {
      console.error("User fetch error:", userError);
      loginMessage.textContent = "Login successful, but profile not found.";
      loginMessage.style.color = "red";
      return;
    }

    localStorage.setItem("currentUser", JSON.stringify(userData));

    loginMessage.textContent = "Login successful!";
    loginMessage.style.color = "green";

    window.location.href = "dashboard.html";
  });
}