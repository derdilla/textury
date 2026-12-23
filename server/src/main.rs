use axum::Router;
use server::app::App;
use server::{api, config};
use std::fs;
use std::{net::SocketAddr, str::FromStr};
use tower_cookies::CookieManagerLayer;
use tracing::{info};

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .init();

    let Some(config) = config::Config::resolve() else {
      return;
    };
    info!("Starting with configuration: {:#?}", &config);

    let state = App::new(&config.db_path, config.backup_path).await.expect("App start failed");
    if state.user_count().await == 0 {
        println!(
            "{}\nInitial token: {}\n{}",
            "=".repeat(40),
            state.add_registration_token(None).await,
            "=".repeat(40)
        );
    }

    let web_router = Router::new().nest("/api/v1", api::router(state.clone()).await);
    let web_router = web_router.with_state(state.clone()).layer(CookieManagerLayer::new());
    let web_addr = SocketAddr::from_str(&config.socket).unwrap();
    let web_listener = tokio::net::TcpListener::bind(&web_addr).await.unwrap();

    if let Some(sock) = config.admin_socket {
        _ = fs::remove_file(&sock);
        let sock_router = api::localhost_admin_router(state);
        let sock_listener = tokio::net::UnixListener::bind(sock).unwrap();
        tokio::try_join!(
            axum::serve(sock_listener, sock_router),
            axum::serve(web_listener, web_router.into_make_service()),
        ).unwrap();
    } else {
        axum::serve(web_listener, web_router.into_make_service())
            .await
            .unwrap();
    }

}
