'use client'

import { ChartSpline } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type CubicBezierTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function CubicBezierToken({ icon: Icon = ChartSpline, ...props }: CubicBezierTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { CubicBezierToken, type CubicBezierTokenProps }
