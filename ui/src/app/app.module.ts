import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { RouteReuseStrategy } from '@angular/router';

import { IonicModule, IonicRouteStrategy } from '@ionic/angular';

import { AppearanceComponent } from './appearance.component';
import { AppComponent } from './app.component';
import { AppRoutingModule } from './app-routing.module';
import { pageFade } from './page-fade';
import { SparkleComponent } from './shared/sparkle.component';
import { SiteSearchComponent } from './shared/site-search.component';

@NgModule({
  declarations: [AppComponent],
  imports: [
    BrowserModule,
    IonicModule.forRoot({ navAnimation: pageFade }),
    AppRoutingModule,
    SparkleComponent,
    AppearanceComponent,
    SiteSearchComponent,
  ],
  providers: [{ provide: RouteReuseStrategy, useClass: IonicRouteStrategy }],
  bootstrap: [AppComponent],
})
export class AppModule {}
